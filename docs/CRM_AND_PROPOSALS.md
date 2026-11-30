# Lead management (CRM) and proposals

Phase 1 business workflow inside the existing CMS: website inquiry → lead → follow-up → proposal → secure client link → response → **manual** onboarding in Client Management. No TIMS integration.

## Where things live

| Part | Location |
| --- | --- |
| CRM app | `backend/apps/crm/` (models, `services.py`, `stats.py`, `views.py`, `urls.py`, `timeutils.py`, tests) |
| Proposals app | `backend/apps/proposals/` (models, `pricing.py`, `services.py`, `pdf.py`, `views_staff.py`, `views_public.py`, email templates, tests) |
| Staff API | `/api/v1/admin/crm/…`, `/api/v1/admin/proposals/…` (ADMIN / SUPER_ADMIN only) |
| Public API | `/api/v1/proposal-access/<token>/…` (token is the credential) |
| Staff UI | `website/src/admin/crm/`, `website/src/admin/proposals/` → CMS sidebar group **Sales** (`/admin/crm/*`) |
| Client page | `website/src/pages/public/ProposalViewPage.tsx` → `/proposal/<token>` |
| Shared client document | `website/src/components/proposal/ProposalDocument.tsx` (staff preview and client page render the same component from the same API shape) |
| Scheduled jobs | `deploy/systemd/tavqen-crm.{service,timer}` |
| Private PDFs | `PRIVATE_MEDIA_ROOT/proposals/<proposal id>/` (never served by nginx) |

## Access

Team-based permissions (see `docs/STAFF_PERMISSIONS.md`): `leads.*`, `proposals.*` (`approve` = internal sign-off, `send` = client links), `proposal_templates.*`, `proposal_settings.manage_settings`. Super admins and admins hold all of them; the **Sales team** holds them by default except `proposals.approve`, which can be granted to a manager. Editors and clients have none. Anonymous visitors can only view / respond to one proposal with a valid link.

Every staff view declares its permission resource and uses `ResourcePermission` (a test walks the URL conf to prove it); the UI mirrors `grants` from `/api/v1/auth/me/`. Everyone with lead access sees all leads; leads can be assigned to staff holding `leads.edit`.

## Leads

* Every non-spam website inquiry creates exactly one lead (one-to-one, in a savepoint: a CRM failure never loses the inquiry; `manage.py sync_inquiry_leads` repairs). Manual leads (referral, direct contact, …) are created in the CMS; “Website contact form” is reserved for real submissions.
* **Workflow** (validated in `crm/services.py`): NEW → CONTACTED / QUALIFIED / LOST; CONTACTED → QUALIFIED / LOST; QUALIFIED → PROPOSAL_PREP / LOST; PROPOSAL_PREP → PROPOSAL_SENT / QUALIFIED / LOST; PROPOSAL_SENT → NEGOTIATION / WON / LOST / PROPOSAL_PREP; NEGOTIATION → WON / LOST / PROPOSAL_PREP. Leaving WON or LOST (“reopen”) requires a reason. The generic edit endpoint cannot change status, assignment, organization or archive state.
* Every change writes an append-only history row (`LeadStatusChange`, `LeadAssignment`), a SYSTEM timeline activity and an `AuditLog` entry (`resource` = `crm-lead` / `crm-followup`, details in `changes.event`).
* Leads are archived, never deleted.
* **Follow-ups**: pending / completed / cancelled. “Overdue”, “today” and “upcoming” are computed in `CRM_TIME_ZONE` (default Asia/Kolkata); timestamps are stored in UTC.

## Proposals

* Belong to a lead; numbered `PRO-<year>-<id>`; one or more **versions**. Client content, prices, taxes, schedule and the PDF live on the version; `internal_notes` live on the proposal and are never serialized for clients.
* **Money** is computed only in `proposals/pricing.py` (Decimal, half-up to 2 places): line totals → subtotal → discount (percent ≤ 100 or fixed ≤ subtotal) → taxable amount → taxes (each on the taxable amount, not compounded) → total. Totals sent by any client are ignored. Payment schedules are all-percentages or all-amounts; they must add up to 100 % / the total before review, approval or sending.
* **Taxes** are configured under Proposal settings (none are seeded or assumed). A version stores a snapshot (name, rate, amount); changing or deactivating a tax never alters sent versions.
* **Status**: DRAFT → INTERNAL_REVIEW → APPROVED (either can go back to DRAFT); APPROVED → SENT only through *Send*; SENT → VIEWED on the first client open; SENT/VIEWED → ACCEPTED / REJECTED by the client; → EXPIRED once valid-until has passed; DRAFT … VIEWED → WITHDRAWN (reason required). Edits are only possible in DRAFT.
* **Versioning**: sending locks the version (`locked_at`), renders and stores its PDF (SHA-256 recorded). Changes after sending require *Create revision* (reason required): the old version is kept unchanged, a new DRAFT version is created and every client link is revoked. A response belongs to exactly one version; a revision never inherits it.
* **Templates** hold reusable content; applying one copies it (nothing stays linked). No company claims are seeded.

## Secure client links

* 256-bit random token; only its SHA-256 is stored (`ProposalAccessLink.token_hash`); bound to one version; revocable; *Resend new link* rotates the token (old URL stops working).
* **Validity rule**: a link can be **opened** while not revoked, before `expires_at` (issued for `link_expiry_days`, default 30) and while its version is the proposal’s current version. A client can **respond** only if, in addition, the proposal is SENT or VIEWED, today (business time zone) is on or before the version’s valid-until date, and the version has no response yet.
* Public responses: `Cache-Control: private, no-store`, `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer`; `/proposal/` is noindex in server-rendered meta (which also disables analytics) and disallowed in the default robots.txt; per-IP throttles (`proposal_access`, `proposal_response`) plus an nginx `limit_req` zone.
* Without SMTP the link is shown once to the sending admin to share manually; delivery status records “accepted by the mail server”, never “delivered”.
* Accepting requires ticking an acknowledgement and is recorded as a business response (name, email, comment, version, time, IP, user agent) — **not** a digital signature.

## CRM sync and onboarding

Automatic, forward-only, never out of WON/LOST: proposal created → lead PROPOSAL_PREP; sent → PROPOSAL_SENT; revised after sending → NEGOTIATION; accepted → WON. Rejected → no status change (the team decides).

**Nothing creates client accounts, approves organizations, sends invitations or creates projects.** The lead’s *Client onboarding* tab lists possible existing organizations (by email, domain, company) to link, or opens the existing Client Management form pre-filled; approval and invitations stay there.

## Notifications

Email via the existing SMTP helper (`apps.core.utils.notify`), only after the transaction commits, never raising:
new inquiry (team email now links the lead), lead assigned (to the assignee), follow-up due (`send_followup_reminders`, once per follow-up), proposal accepted / rejected / client comment (creator, assignee and `NOTIFY_EMAILS`). Without `EMAIL_HOST` nothing is sent; the dashboards show the same information.

## Operations

```bash
python manage.py sync_inquiry_leads [--dry-run]   # create missing leads (idempotent)
python manage.py send_followup_reminders          # every ~10 min (systemd timer)
python manage.py expire_proposals                 # every ~10 min (systemd timer)
```

Expiry is also applied whenever a proposal is opened by staff or the client.
