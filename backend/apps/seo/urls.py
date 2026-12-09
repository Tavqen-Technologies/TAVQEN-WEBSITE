"""/api/v1/admin/seo/... routes."""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views, views_work

router = DefaultRouter(trailing_slash=True)
router.include_root_view = False
router.register("pages", views.PageSEOViewSet, basename="admin-seo-pages")
router.register("issues", views.IssueViewSet, basename="admin-seo-issues")
router.register("redirects", views.RedirectViewSet, basename="admin-seo-redirects")
router.register("tasks", views_work.TaskViewSet, basename="admin-seo-tasks")

urlpatterns = [
    path("overview/", views.OverviewView.as_view(), name="admin-seo-overview"),
    path("team/", views.TeamView.as_view(), name="admin-seo-team"),
    path("history/", views.HistoryView.as_view(), name="admin-seo-history"),
    path("audit/runs/", views.AuditRunView.as_view(), name="admin-seo-audit"),
    path("sitemap/", views.SitemapView.as_view(), name="admin-seo-sitemap"),
    path("robots/", views.RobotsView.as_view(), name="admin-seo-robots"),
    path("robots/validate/", views.robots_validate, name="admin-seo-robots-validate"),
    path("robots/restore/", views.robots_restore, name="admin-seo-robots-restore"),
    path("structured-data/", views.StructuredDataView.as_view(), name="admin-seo-structured-data"),
    path("images/", views.ImageSEOView.as_view(), name="admin-seo-images"),
    path("settings/", views.SettingsView.as_view(), name="admin-seo-settings"),
    path("bulk/export/", views.bulk_export, name="admin-seo-bulk-export"),
    path("bulk/preview/", views.BulkPreviewView.as_view(), name="admin-seo-bulk-preview"),
    path("bulk/apply/", views.BulkApplyView.as_view(), name="admin-seo-bulk-apply"),
    path("performance/", views.PerformanceView.as_view(), name="admin-seo-performance"),
    path("links/", views_work.LinksView.as_view(), name="admin-seo-links"),
    path("reports/", views_work.ReportView.as_view(), name="admin-seo-reports"),
    path("reports/export/", views_work.ReportExportView.as_view(), name="admin-seo-reports-export"),
    path("performance/import/", views.PerformanceImportView.as_view(), name="admin-seo-performance-import"),
    path("performance/imports/<int:pk>/", views.PerformanceImportView.as_view(), name="admin-seo-performance-import-delete"),
    path("", include(router.urls)),
]
