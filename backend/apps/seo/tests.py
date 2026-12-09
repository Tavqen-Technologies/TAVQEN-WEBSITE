"""SEO workspace tests: Phase 3 workflow, dashboard data, verification and
the guarantee that none of it changes the public SEO output.

Run with:  python manage.py test apps.seo
"""

from __future__ import annotations

import io
from datetime import date, timedelta

from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.cms.models import SEOSettings
from apps.seo import audit
from apps.seo.models import SEOIssue, SEOTask, SearchPerformanceImport, SearchPerformanceRow
from apps.seo.views import resolve_public

PASSWORD = "Str0ng-Passw0rd!x"
A = "/api/v1/admin/seo"


class SeoPhase3Tests(TestCase):
    def setUp(self):
        cache.clear()
        call_command("seed_site", stdout=io.StringIO())
        self.admin = User.objects.create_user("admin@example.com", PASSWORD, role=Role.ADMIN)
        self.seo = User.objects.create_user("seo@example.com", PASSWORD, role=Role.SEO_TEAM, first_name="Sana")
        self.content = User.objects.create_user("content@example.com", PASSWORD, role=Role.CONTENT_TEAM)  # seo.view + seo.edit only
        self.sales = User.objects.create_user("sales@example.com", PASSWORD, role=Role.SALES_TEAM)  # no SEO access

    def api(self, user):
        c = APIClient()
        c.force_authenticate(user)
        return c

    def save_audit(self):
        res = audit.run_checks()
        audit.persist(res["findings"], self.admin, pages_scanned=len(res["inventory"]))

    # ---- public output is untouched -------------------------------------------
    def test_workspace_activity_does_not_change_public_metadata(self):
        paths = ["/", "/about", "/what-we-build", "/contact"]
        before = {p: resolve_public(p) for p in paths}
        robots_before = self.client.get("/robots.txt").content
        sitemap_before = self.client.get("/sitemap.xml").content
        c = self.api(self.seo)
        self.save_audit()
        for url in ["/overview/", "/pages/", "/links/", "/reports/", "/performance/", "/issues/summary/"]:
            self.assertEqual(c.get(A + url).status_code, 200, url)
        c.post(f"{A}/tasks/", {"title": "Write about page title", "path": "/about", "assigned_to": self.seo.pk}, format="json")
        self.assertEqual({p: resolve_public(p) for p in paths}, before)
        self.assertEqual(self.client.get("/robots.txt").content, robots_before)
        self.assertEqual(self.client.get("/sitemap.xml").content, sitemap_before)
        self.assertFalse(SEOSettings.objects.exists())  # reading/reporting never creates SEO records

    # ---- dashboard ----------------------------------------------------------------
    def test_overview_keeps_existing_keys_and_adds_actionable_data(self):
        self.save_audit()
        d = self.api(self.seo).get(f"{A}/overview/").json()
        for key in ["cards", "severity", "top_issues", "health", "last_audit", "open_issues", "pending_review", "redirects", "limitations"]:
            self.assertIn(key, d)
        self.assertIn("formula", d["health"])  # the existing score and its explanation are preserved
        self.assertTrue(d["needs_attention"])
        group = d["needs_attention"][0]
        self.assertTrue({"code", "title", "severity", "fix", "pages", "link", "count"} <= set(group))
        self.assertNotIn("info", {g["severity"] for g in d["needs_attention"]})
        self.assertIn("definitions", d["progress"])
        self.assertEqual(d["progress"]["issues_open"], SEOIssue.objects.filter(status__in=["open", "in_progress"]).count())
        self.assertFalse(d["data_sources"]["search_console"]["connected"])
        self.assertIn("percent", d["image_seo"])

    def test_page_list_reports_completeness_from_existing_fields(self):
        rows = {r["path"]: r for r in self.api(self.seo).get(f"{A}/pages/").json()["results"]}
        about = rows["/about"]["completeness"]
        self.assertIn("Target query recorded", about["missing"])
        self.assertEqual(about["done"] + len(about["missing"]), about["total"])

    # ---- verified resolution ----------------------------------------------------------
    def test_issue_cannot_be_marked_resolved_while_still_detected(self):
        self.save_audit()
        issue = SEOIssue.objects.get(code="missing_focus_keyword", path="/about")
        c = self.api(self.seo)
        res = c.patch(f"{A}/issues/{issue.pk}/", {"status": "resolved"}, format="json")
        self.assertEqual(res.status_code, 400)
        issue.refresh_from_db()
        self.assertEqual(issue.status, "open")
        # Fix the underlying condition (publish a focus query), then it can be resolved.
        c.post(f"{A}/pages/save/", {"path": "/about", "focus_keyword": "software studio", "intent": "publish"}, format="json")
        res = c.patch(f"{A}/issues/{issue.pk}/", {"status": "resolved"}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        issue.refresh_from_db()
        self.assertEqual(issue.status, "resolved")
        self.assertTrue(issue.details.get("verified"))

    def test_ignoring_still_needs_a_reason(self):
        self.save_audit()
        issue = SEOIssue.objects.filter(status="open").first()
        c = self.api(self.seo)
        self.assertEqual(c.patch(f"{A}/issues/{issue.pk}/", {"status": "ignored"}, format="json").status_code, 400)
        self.assertEqual(c.patch(f"{A}/issues/{issue.pk}/", {"status": "ignored", "ignore_reason": "Intentional"}, format="json").status_code, 200)

    def test_issue_summary_counts(self):
        self.save_audit()
        d = self.api(self.seo).get(f"{A}/issues/summary/").json()
        self.assertEqual(sum(d["by_status"].values()), SEOIssue.objects.count())

    # ---- tasks ---------------------------------------------------------------------------
    def test_task_workflow_and_permissions(self):
        self.save_audit()
        issue = SEOIssue.objects.filter(status="open").first()
        reviewer, editor = self.api(self.seo), self.api(self.content)
        self.assertEqual(self.api(self.sales).get(f"{A}/tasks/").status_code, 403)
        self.assertEqual(editor.post(f"{A}/tasks/", {"title": "x"}, format="json").status_code, 403)
        bad = reviewer.post(f"{A}/tasks/", {"title": "Fix", "assigned_to": self.sales.pk}, format="json")
        self.assertEqual(bad.status_code, 400)  # assignee must be able to edit SEO
        res = reviewer.post(f"{A}/tasks/", {"title": "Fix finding", "issue": issue.pk, "assigned_to": self.content.pk,
                                           "due_date": str(timezone.localdate() + timedelta(days=3))}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        tid = res.json()["id"]
        self.assertEqual(res.json()["path"], issue.path if issue.page_kind != "redirect" else "")
        move = lambda c, s, **kw: c.post(f"{A}/tasks/{tid}/transition/", {"status": s, **kw}, format="json")  # noqa: E731
        self.assertEqual(move(editor, "completed").status_code, 403)
        self.assertEqual(move(reviewer, "completed").status_code, 400)  # must be in review first
        self.assertEqual(move(editor, "in_progress").status_code, 200)
        self.assertEqual(move(editor, "in_review", note="Title rewritten").status_code, 200)
        self.assertEqual(editor.patch(f"{A}/tasks/{tid}/", {"title": "renamed"}, format="json").status_code, 403)
        done = move(reviewer, "completed")
        self.assertEqual(done.json()["status"], "completed")
        task = SEOTask.objects.get(pk=tid)
        self.assertEqual(task.completed_by, self.seo)
        self.assertEqual(task.comments.count(), 1)
        issue.refresh_from_db()
        self.assertEqual(issue.status, "open")  # completing a task never resolves an audit issue
        self.assertEqual(done.json()["issue_detail"]["status"], "open")
        # Comments need seo.edit; read-only staff can only view.
        self.assertEqual(editor.post(f"{A}/tasks/{tid}/comments/", {"body": "thanks"}, format="json").status_code, 201)
        detail = reviewer.get(f"{A}/tasks/{tid}/").json()
        self.assertEqual(len(detail["comments"]), 2)
        self.assertEqual(self.api(self.content).delete(f"{A}/tasks/{tid}/").status_code, 403)

    def test_other_staff_cannot_move_someone_elses_task(self):
        t = SEOTask.objects.create(title="Mine", assigned_to=self.seo, created_by=self.admin)
        self.assertEqual(self.api(self.content).post(f"{A}/tasks/{t.pk}/transition/", {"status": "in_progress"}, format="json").status_code, 403)

    def test_my_work_counts_overdue_tasks(self):
        SEOTask.objects.create(title="Late", assigned_to=self.seo, due_date=timezone.localdate() - timedelta(days=1))
        SEOTask.objects.create(title="Done", assigned_to=self.seo, status="completed")
        work = self.api(self.seo).get(f"{A}/overview/").json()["my_work"]
        self.assertEqual((work["tasks_open"], work["tasks_overdue"]), (1, 1))

    # ---- search performance ---------------------------------------------------------------
    def _import(self, kind, start, end, rows):
        imp = SearchPerformanceImport.objects.create(kind=kind, start_date=start, end_date=end, row_count=len(rows))
        SearchPerformanceRow.objects.bulk_create([SearchPerformanceRow(report=imp, key=k, clicks=c, impressions=i, ctr=round(100 * c / i, 2), position=p)
                                                  for k, c, i, p in rows])
        return imp

    def test_performance_compares_periods_and_finds_ctr_opportunities(self):
        d1, d2 = date(2026, 9, 1), date(2026, 10, 1)
        self._import("queries", d1, d1 + timedelta(days=27), [("alpha", 10, 100, 5.0), ("beta", 5, 400, 12.0)])
        self._import("queries", d2, d2 + timedelta(days=27), [("alpha", 12, 300, 4.0), ("beta", 2, 200, 14.0), ("gamma", 1, 900, 9.0)])
        cmp = self.api(self.seo).get(f"{A}/performance/").json()["compare"]["queries"]
        self.assertEqual(cmp["periods"]["previous"]["start_date"], "2026-09-01")
        self.assertEqual([g["key"] for g in cmp["gaining"]], ["gamma", "alpha"])
        self.assertEqual([g["key"] for g in cmp["losing"]], ["beta"])
        self.assertTrue(cmp["gaining"][0]["new"])
        self.assertEqual([r["key"] for r in cmp["ctr_opportunities"]["rows"]], ["gamma"])
        self.assertEqual(cmp["source"], "google_search_console_csv")

    def test_performance_without_previous_period_explains_itself(self):
        self._import("pages", date(2026, 10, 1), date(2026, 10, 28), [("http://localhost:5173/", 5, 100, 3.0)])
        cmp = self.api(self.seo).get(f"{A}/performance/").json()["compare"]["pages"]
        self.assertNotIn("gaining", cmp)
        self.assertIn("earlier report", cmp["note"])

    # ---- internal links and reports -----------------------------------------------------------
    def test_link_overview(self):
        d = self.api(self.seo).get(f"{A}/links/").json()
        paths = {r["path"] for r in d["pages"]}
        self.assertIn("/", paths)
        self.assertEqual(d["summary"]["pages"], len(d["pages"]))
        self.assertEqual(d["summary"]["orphans"], sum(1 for r in d["pages"] if r["orphan"]))

    def test_report_period_counts_and_csv(self):
        self.save_audit()
        c = self.api(self.seo)
        today = timezone.localdate()
        r = c.get(f"{A}/reports/", {"start": str(today - timedelta(days=7)), "end": str(today)}).json()
        self.assertEqual(r["issues_detected"], SEOIssue.objects.count())
        self.assertEqual(r["audit_runs"]["count"], 1)
        self.assertEqual(r["sources"]["search_console"], "google_search_console_csv")
        old = c.get(f"{A}/reports/", {"start": "2020-01-01", "end": "2020-01-31"}).json()
        self.assertEqual((old["issues_detected"], old["audit_runs"]["count"]), (0, 0))
        self.assertEqual(c.get(f"{A}/reports/", {"start": "2026-02-01", "end": "2026-01-01"}).status_code, 400)
        csv_res = c.get(f"{A}/reports/export/", {"start": str(today - timedelta(days=7)), "end": str(today)})
        self.assertEqual(csv_res.status_code, 200)
        body = csv_res.content.decode()
        self.assertIn("Period", body)
        self.assertIn("SEO engine", body)
        self.assertEqual(self.api(self.sales).get(f"{A}/reports/").status_code, 403)
