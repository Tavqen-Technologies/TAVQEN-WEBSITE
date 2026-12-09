# Tavqen Client Portal

A multi-tenant workspace for Tavqen's clients, built as an isolated module of the existing site.
It has **no dependency on Tavqen TIMS**: staff publish client-facing updates manually.

## Where things live

| Part | Location |
| --- | --- |
| Django app | `backend/apps/client_portal/` (models, permissions, services, `views_auth.py`, `views_client.py`, `views_staff.py`, email templates, tests) |
| Client API | `/api/v1/client/...` |
| Staff API | `/api/v1/admin/clients/...` (administrators only) |
| Client UI | `website/src/client/` → routes `/client/*` (own layout, auth context, lazy chunk) |
| Staff UI | `website/src/admin/clients/` → CMS sidebar group **Clients** (`/admin/clients/*`) |
| Private files | `PRIVATE_MEDIA_ROOT/client_portal/<organization id>/` (never served by nginx) |

## Key decisions

- **Accounts.** Client users are ordinary `accounts.User` rows with the new role `CLIENT`. `CLIENT` is not a CMS role, so every existing CMS permission check refuses it, the CMS login rejects it, and client accounts are hidden from (and cannot be created in) CMS → Administrators. Staff accounts cannot accept client invitations.
- **Tenancy.** `ClientOrganization` ← `ClientMembership` (role, status, per-member capability overrides) → `User`. A user may belong to several organizations; the active one is stored in the session and re-checked on every request.
- **Authorization.** `permissions.resolve_membership()` runs for every client request and requires: authenticated CLIENT user, active account, ACTIVE membership, ACTIVE organization. All querysets are built from that membership (`projects_for`, `documents_for`, `tickets_for`, `approvals_for`, `invoices_for`), so foreign ids return 404.
- **Capabilities** (defaults per role, overridable per member by staff): `view_all_projects`, `view_documents`, `view_invoices`, `view_all_tickets`, `submit_tickets`, `respond_approvals`, `invite_members`, `manage_members`.
- **Onboarding is manual.** Inquiries never create accounts. Staff create an organization (PENDING) → approve it → invite people. The first person to accept becomes Organization Owner. Owners may invite only Project manager / Member / Finance contact (configurable per organization).
- **Invitations.** 256-bit random token; only its SHA-256 is stored; tied to organization + email + role; single-use (claimed with a conditional UPDATE); expires (`CLIENT_INVITATION_EXPIRY_HOURS`); resend issues a new token; at most one pending invitation per organization/email (DB constraint). Opening the emailed link is the email-ownership verification.
- **Visibility.** Projects and updates are internal until staff make them client-visible / publish them. Draft invoices, staff-only documents, internal notes and internal ticket notes are never returned by client endpoints.
- **Files.** Allow-listed types checked by extension *and* content signature (Office files are opened as ZIPs; macros/embedded programs rejected; no SVG/HTML/executables). Downloads go through authorised endpoints with `Content-Disposition: attachment`, `no-store` and a sandbox CSP.
- **Money.** `DecimalField` throughout; totals computed on the server; payments cannot exceed the balance; invoice status is derived only from payments staff actually recorded. No payment gateway.
- **History.** Business records use `PROTECT`; organizations are archived, not deleted; replacing a document keeps the previous version; every important action is written to the existing `AuditLog` (`resource` = `client-*`) and shown under Clients → Client activity.

## Phase 2 additions (2026-11-25)

All additive; migration `client_portal/0003_phase2_portal` (new nullable/defaulted fields, one new table, backfill of existing data, reversible). Backup taken first: `backend/db.sqlite3.backup-2026-11-25-before-phase2-client-portal`.

| Area | What changed |
| --- | --- |
| Dashboard | `/client/dashboard/` now returns `summary` (active/completed projects, pending approvals, open tickets, documents, unpaid invoices + outstanding per currency for invoice viewers), `action_required` (approvals the member may answer, tickets waiting for the client, projects in review, invoices overdue or due within `CLIENT_INVOICE_REMINDER_DAYS`), per-project `progress`, `milestones_overdue`, `latest_update`, and `activity`. Old keys are kept. |
| Activity | `/client/activity/?project=&limit=` - computed on request from the same scoped querysets as every other client endpoint (`client_portal/activity.py`). No new audit rows; never internal notes, drafts, internal projects, staff-only documents or staff surnames. |
| Projects | `ClientProject.client_contact` (staff user; the client only sees the name). Delayed milestones flagged (`overdue`). Project detail shows activity and deliverables (Design/Deliverable documents + signed-off approvals). |
| Updates | `ProjectUpdate.documents` (M2M). Clients only see attached documents their membership can already open (`documents_for`); attaching never widens visibility. |
| Documents | `ClientDocument.version_number` (backfilled from `previous_version` chains); shown to clients with "uploaded by" (first name only). Documents referenced by approvals/invoices or with version history can no longer be deleted (change visibility instead). |
| Approvals | `ClientApprovalResponse` - append-only history: round, decision, comment, who, timestamp and the exact document version decided on. Staff action `POST .../approvals/{id}/resubmit/` (needs `client_approvals.create`) starts a new round after "changes requested", optionally with a new document version. One decision per round (conditional update + unique constraint). |
| Support | Server-side status transitions (`services.ticket_transitions`); invalid moves return 400. Clients can reopen resolved/closed requests within `CLIENT_TICKET_REOPEN_DAYS` (with a reason); org change requests need `submit_tickets`. |
| Invoices | `ClientInvoice.payment_instructions` (client-facing, prefilled from `CLIENT_DEFAULT_PAYMENT_INSTRUCTIONS`). Generated PDF (`/client/invoices/{id}/pdf/`, staff `/admin/clients/invoices/{id}/pdf/`) built with ReportLab from stored Decimal values - never internal or payment notes. Client invoice detail page with payment history and overdue explanation. Still no payment gateway. |
| Reminders | `python manage.py client_portal_reminders [--dry-run]` - invoices due soon/overdue (finance audience) and approvals due within 2 days. Idempotent (dedupe keys); never changes invoice status. Schedule it daily, e.g. next to the CRM timer. |
| UI | Shared client patterns in `website/src/client/ui.tsx` (breadcrumb page header, stat tiles, skeletons, file picker, activity list, responsive table/cards, filter chips). New routes `/client/invoices/:id`, `/client/activity`. Bell icon for notifications. All lists usable at 360 px with no horizontal overflow. |

Not implemented on purpose: a task system (milestones + updates cover client-facing progress without exposing internal work), online payments, and a "mobile-app-only" document restriction (no such restriction existed to preserve).

Email: notifications/invitations are only emailed when `EMAIL_HOST` is set. Without SMTP everything still appears in-app and invitation links are shown to staff.

## Manual verification checklist

1. CMS → Clients → Organizations → New organization; approve it.
2. Invite the primary contact. Without SMTP the dialog shows the single-use link.
3. Open the link in a private window → create the account → you land on `/client/dashboard` as Organization owner.
4. As staff: create a project (keep it Internal), add milestones, publish an update, make it Visible to the client, upload a document, request an approval, create and issue an invoice, record a payment.
5. As the client: check dashboard, project timeline, documents download, approve the request, open a support ticket with an attachment; as staff reply and add an internal note; confirm the client never sees the note.
6. Invite a Member from the client's Organization → Members page; accept; confirm the member sees no projects until staff grant access and cannot open Invoices.
7. Reuse an accepted link, a revoked link and an expired link → all refused.
8. Suspend the organization → the client is signed out of data immediately and cannot sign in.
9. Sign in to the CMS with the client account → refused. Open `/api/v1/admin/clients/organizations/` as the client → 403.
