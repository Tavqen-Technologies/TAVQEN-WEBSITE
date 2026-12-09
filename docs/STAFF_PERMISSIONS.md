# Staff roles and permissions

Internal (Tavqen) accounts get access from **one primary role** plus **individually granted permissions**. Client Portal accounts (`CLIENT`) are separate: they never hold staff permissions and are authorised by organization membership (`docs/CLIENT_PORTAL.md`).

## Where things live

| Part | Location |
| --- | --- |
| Permission catalogue, role defaults, checks | `backend/apps/core/access.py` (`RESOURCES`, `ROLE_DEFAULTS`, `has_perm`, `ResourcePermission`) |
| Stored grants | `User.extra_permissions` (list of `resource.action`), migration `accounts/0003` |
| Assigned client projects | `ClientProject.assigned_staff`, migration `client_portal/0002` |
| Staff management API | `/api/v1/admin/users/` (+ `catalogue/`), needs `users.manage` |
| Effective permissions for the UI | `/api/v1/auth/me/` → `grants` |
| UI permission map | `website/src/admin/access.ts` (sidebar + route guard), `can()` in `website/src/admin/auth.tsx` |
| Staff screen | CMS → System → **Staff & permissions** (`/admin/users`) |
| Tests | `backend/apps/core/test_access.py`, `website/src/test/team-permissions.test.tsx` |

## Roles

| Role | Default access |
| --- | --- |
| Super admin | Everything; the only role that can create, change or delete super-admin accounts |
| Admin | Everything, including staff and permission management |
| Editor | Unchanged original content role: create/edit drafts, no delete/publish, SEO metadata for review |
| SEO team | Whole SEO workspace (incl. settings and robots.txt); read-only website content |
| Sales team | Leads, follow-ups, proposals (create/edit/send, not *approve*), templates, proposal settings; organizations, client users, invitations, client projects; read-only client documents, approvals, invoices, inquiries, services/products/projects |
| Content team | Pages, services, team, FAQs, legal, products, portfolio (create/edit/publish, no delete), navigation, media, SEO metadata |
| Support team | Support tickets (view/reply), client activity, and **only assigned** client projects with their documents and approvals |

The exact lists are `ROLE_DEFAULTS` in `access.py`; the staff screen shows them per role.

## Permissions

`<resource>.<action>`; actions are `view`, `view_assigned`, `create`, `edit`, `delete`, `publish`, `approve`, `send`, `export`, `manage_settings` (and `users.manage`). Resources follow the real features and are grouped by sidebar category for display only, e.g. `pages`, `products`, `inquiries`, `leads`, `proposals`, `client_invoices`, `seo`, `site_settings`, `audit_log`. A grant works wherever the feature lives: an SEO user granted `leads.view` sees *Sales › Leads*.

* `users.manage` cannot be granted; only Super admin / Admin manage staff.
* Nobody can change their own role, permissions or active status.
* `view_assigned` limits Client Portal querysets to projects the user is assigned to (other ids return 404).
* Every change to a role or grant is audited (`resource=users`, `changes.granted` / `changes.revoked`).
* Grants apply on the next request (permissions are computed per request); deactivating an account removes all access.

## Enforcement

Every `/api/v1/admin/` view declares `permission_resource` and uses `ResourcePermission` (or the SEO / dashboard equivalents). Reads need `view`, create `create`, update `edit`, delete `delete`; workflow actions are mapped explicitly (`publish`, proposal `send`, invoice `send` = issue, proposal → *Approved* needs `proposals.approve`). A test walks the URL conf to check no admin route is unprotected. The frontend hides links and buttons using the same codes, but never decides access.

## Migration of existing accounts

Additive only: no existing user's role changed and nobody received grants. Existing Admins gained staff management and global SEO settings (they previously required Super admin), because Admin now means full access. To move someone into a team, edit them on the staff screen.

## SEO tasks (Phase 3)

Uses the existing `seo.*` permissions — no new codes. `seo.view`: read tasks, internal linking and reports. `seo.edit`: comment and move one's own task To do → In progress → In review. `seo.publish`: create, edit, assign, delete tasks and complete (review) or reopen them. Every change is audited (`resource=seo-task`).

