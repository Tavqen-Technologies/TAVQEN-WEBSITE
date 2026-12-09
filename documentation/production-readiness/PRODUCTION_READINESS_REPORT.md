# Tavqen Technology: production-readiness report

Date: 2026-12-08 · Branch: `redesign/phase-3` · Nothing has been committed, pushed, deployed or sent.

## Business decisions recorded on 2026-12-08

| Decision | How it is reflected |
| --- | --- |
| Tavqen Technology is **not a registered company** | No document, email or page describes it as registered. The registered-name field is optional and empty; proposals show the brand name "Tavqen Technology" only. |
| **No GST or other tax registration, no confirmed tax details** | No tax rate exists in the system, so proposals show no tax line. The tax-number and tax-note fields are optional and empty. Nothing was invented. |
| Business email is **`tavqentechnologies@gmail.com`** | Used in the configuration plan as From, Reply-To and team inbox. The development database's contact email was `tavqentechnology@gmail.com` (no "ies"); I corrected it to the address you gave. |
| Send through **Gmail**, never spoof Gmail through SES | New `gmail` provider (Gmail SMTP with a Google app password). SES stays in the code as a future option and now refuses any public-mailbox From address. |

## Verdict

**The application code is ready for a staging deployment. It is not ready for public launch.**
What stands between here and launch: a Google app password that only you can create, a database backup
containing personal data in the Git history on GitHub, uncommitted work, and a production server that has
never been built or inspected.

What could not be inspected, and is therefore **not** covered by this report: the AWS account (EC2, security
groups, IAM), any DNS zone, the production server, and TLS. This machine has no AWS CLI configuration, no SSH
configuration and no `backend/.env`. The security audit covers the code and the deployment files in the
repository only. It is not a penetration test. **No real email has been sent through Gmail or SES;** both
were tested against stand-ins.

## A. Critical blockers

| # | Blocker | Why it blocks | What resolves it |
| --- | --- | --- | --- |
| A1 | **Email cannot send until a Google app password exists.** The Gmail integration is built and tested, but it needs 2-Step Verification on `tavqentechnologies@gmail.com` and an app password, which only the account owner can create. | Without it the site sends nothing: inquiries and proposals are still saved, and proposal links must be shared by hand. | Section F1, then `docs/EMAIL.md` section 3. No DNS change is needed. |
| A2 | **A database backup is tracked in Git and is on `origin/main`:** `backend/db.sqlite3.backup-2026-11-23-before-section-products` (commit `9e20eef`). It holds 2 user accounts with email addresses and password hashes, 2 inquiries, sessions and the audit log. | Anyone with read access to the repository has that data. | Decision F5. I did not rewrite history or delete the file. |
| A3 | **All of this work is uncommitted:** 147 changed or new files on `redesign/phase-3`, including the earlier Phase 3 work and 16 migrations. | `deploy/scripts/deploy.sh` deploys with `git pull`. Nothing here reaches a server until it is committed and merged. | Your approval to commit (F6). |
| A4 | **No production environment has been verified.** `DEPLOYMENT.md` still describes a server that has never been built. Backups, restore, TLS and firewall rules are untested. | A first deployment with no tested backup or rollback is the riskiest moment of the project. | Staging deployment and the checklist in section G. |

## B. High priority

| # | Item | Detail |
| --- | --- | --- |
| B1 | **Legal, tax and registration information must be added later** | None exists today and none was invented. See "Information to add later" below. Until then proposals carry no tax line, no tax number and no registered name. Whether tax must be charged, and what the proposal terms should say for an unregistered business, are questions for an accountant and a legal adviser. |
| B7 | **Gmail sending limits and visibility** | A free Gmail account may send to about 500 recipients a day; over that Google blocks the whole mailbox for up to a day. The site stops itself at 300 (`EMAIL_DAILY_LIMIT`). Gmail does not report delivery or bounces to the site: the furthest status is "accepted", and bounces arrive in the inbox for a person to read and block. Clients see a `@gmail.com` sender. |
| B8 | **The app password is a credential for the business mailbox** | Anyone holding it can send mail as the business. It must exist only in the server's `.env` (mode 600) and be revoked from the Google account if the server is ever compromised. |
| B2 | Off-site backups are not configured | `backup.sh` writes to the same disk as the database. A lost disk loses both. |
| B3 | SQLite is the production database | Adequate for a small team and low traffic, and the code is built for it (WAL, immediate transactions, at most 3 workers). It has one writer at a time and no replica. Plan a move to PostgreSQL before client-portal use grows. |
| B4 | Email is sent inside the web request, with no retry queue | A provider outage makes that send fail. It is recorded as `failed` in the email log and the proposal screen offers the link for manual sharing, but nothing retries automatically. Follow-up reminders do retry on the next timer run. |
| B5 | No monitoring or alerting exists | A health endpoint and request ids are in place. Nothing watches them yet. |
| B6 | Browser end-to-end tests were not run | Unit, API and type checks ran (section E). The Playwright suite and a manual click-through on real devices did not. Do both on staging. |

## C. Medium priority

| # | Item | Detail |
| --- | --- | --- |
| C1 | Confirmation emails go to whatever address is typed into the public forms | Someone could use the contact or careers form to send a Tavqen email to a third party. Limited by the existing throttles (10 an hour per address in Django, 10 a minute in nginx) and the honeypot field. Add a CAPTCHA if abuse appears. |
| C2 | Tax is per document, not per line item | Every taxed proposal applies its tax rates to the whole discounted subtotal. Mixed-rate proposals cannot be expressed. Recurring and optional items are shown before tax. |
| C3 | "Viewed" means the proposal page loaded the document through its secure link | That is reasonable evidence the link was opened. It is not proof that the named person read it, and a PDF opened from the email attachment is not counted. |
| C4 | Online acceptance is a recorded business response, not an electronic signature | The proposal and PDF say so explicitly. A paper sign-off block is included. No signature provider is integrated. |
| C5 | Nginx drops the site-wide security headers on `/assets/`, `/static/` and `/media/` | Those locations set their own `add_header`, which in nginx replaces the inherited ones. Pages and API responses are unaffected (Django sets the headers itself). Fix on staging where nginx can be tested. |

## D. Low priority

| # | Item |
| --- | --- |
| D1 | PDFs use the built-in Helvetica fonts, which have no rupee sign. Amounts print as `INR 10,57,752.00`. Embedding a licensed font would allow `₹`. |
| D2 | The admin bundle is 556 kB (125 kB gzipped) and the 3D geometry chunk is 987 kB. Both are lazy-loaded; neither blocks launch. |
| D3 | `pip-audit` was installed into the development virtualenv to run the dependency check. It is not in `requirements.txt`. |
| D4 | HSTS is 30 days without `includeSubDomains` or preload, by design. Raise it once every subdomain is HTTPS. |

## E. Completed work (verified)

Verification run on 2026-12-08: backend `manage.py test` 308 passed; frontend `vitest` 68 passed, `tsc -b` clean,
production build succeeds; `manage.py check --deploy` with production settings reports only the two intentional
HSTS warnings; `pip-audit` and `npm audit` report no known vulnerabilities.

### Email

* **One sending service for every email** (`backend/apps/mailer/`), replacing ten separate SMTP calls.
* **Gmail provider** (`EMAIL_PROVIDER=gmail`): Gmail SMTP over STARTTLS with a Google app password. The site
  refuses to start if the password is not an app password, or if the From address is anything other than the
  mailbox itself, so the account password is never stored and no sender is spoofed.
* **Daily sending limit** so a fault or abuse cannot get the business mailbox suspended.
* **SES provider kept for later** (verified domain only, instance role, no access keys). It refuses a
  `gmail.com` or other public-mailbox From address.
* **Honest delivery states.** Each message is logged as queued, accepted, delivered, bounced, complained, rejected,
  failed, suppressed or skipped. "Accepted" is never presented as delivered.
* **Block list:** addresses that bounce can be blocked by hand in the admin screen. (With SES, later, delivery,
  bounce and complaint events arrive through a signature-verified webhook and are blocked automatically.)
* **No duplicate emails:** idempotency keys on every automatic message; one message per recipient.
* **All ten workflows moved over,** with branded HTML and plain-text versions and correct Reply-To (replying to an
  inquiry alert answers the person who wrote in).
* **Admin screen** `/admin/email-log` with status, 30-day counts and the suppression list, under a new permission.
* **`manage.py send_test_email`** to send one message through the configured provider (to your own mailbox only).
* 36 tests, run against stand-ins for Gmail and SES. **No email has been sent to a real mailbox.**

### Proposals

* **Document structure** based on the research in the sources below: 18 new optional sections (executive summary,
  objectives, out of scope, change requests, quality assurance, handover, support, warranty, intellectual property,
  confidentiality, next steps and others). A section appears only when it is filled in, so a small quote stays short.
* **Pricing:** optional items, recurring items (monthly, quarterly, yearly) and per-line discounts. Optional and
  recurring items are listed separately and are never added to the total. All arithmetic is `Decimal`, on the server.
* **No false legal claims:** the PDF, web view and emails use the brand name only. A registered name or tax
  number appears only if someone enters one.
* **New PDF design:** branded cover, overview page with key figures and contents, numbered sections, milestone
  roadmap, price tables, payment-schedule bar, acceptance page, "Page x of y". Checked visually on an 8-page sample
  and with deliberately awkward content (45 line items, very long words, markup, non-Latin characters).
* **The web view, the staff preview and the PDF are built from one outline,** so they always match.
* **Proposal email** rewritten, with the stored PDF attached (the exact file whose hash is recorded) and the secure
  link. An oversized PDF is left out automatically.
* **Delivery status on each client link**, including bounces.
* Existing behaviour kept and re-tested: versions lock on send, a changed sent proposal becomes a new version,
  hashed single-purpose links, private file storage.
* 16 new tests in `apps/proposals/test_document.py`.

### Security and bugs fixed

| Fix | Detail |
| --- | --- |
| Rate limits could be bypassed | Throttles trusted a client-supplied `X-Forwarded-For`. Production now trusts exactly the configured number of proxies (`NUM_PROXIES`). |
| Rate limits were counted per worker | A shared file cache (`CACHE_DIR`) makes the limit apply once across all workers. |
| API documentation was public | `/api/docs/`, `/api/redoc/` and `/api/schema/` listed every admin endpoint. Outside development they now require a signed-in system administrator. |
| Password-reset links lasted three days | Now two hours (configurable). |
| Production could start with a placeholder sender | Startup now refuses a `localhost` or `example.com` From address. |
| Background jobs ran unsandboxed | The CRM and backup systemd units now use the same hardening as the web service. |
| `cross-spawn` advisory (critical, build-time only) | Lockfile updated to 7.1.2. It is not part of the browser bundle. |
| Request tracing | Every request gets an id that appears in the log and on the emails it sent. |

Reviewed and found sound: every route without a permission class is an intentional public one (content, forms,
sign-in, token links); uploads are checked by size, extension and file signature; private files are served only
through permission-checked views; no raw SQL built from input, no `mark_safe`, no `dangerouslySetInnerHTML`;
session and CSRF cookies are secure in production.

### Database

* Backup taken first: `backend/db.sqlite3.backup-2026-12-08-before-production-readiness` (integrity ok, git-ignored).
* Two additive migrations applied to the **development** database only: `mailer.0001_initial` and
  `proposals.0003_sections_optional_recurring_items`. Row counts unchanged (6 users, 3 inquiries, 3 leads,
  1 proposal); integrity check ok. No production database was touched.

### Documentation

`docs/EMAIL.md` (Gmail setup, limits, verification, operations, information to add later, SES as a future option), `DEPLOYMENT.md` (email, cache, rollback,
checklist), `ENVIRONMENT.md`, `backend/.env.example`.

## Information to add later (none of it exists today)

| Item | Where it goes | Until then |
| --- | --- | --- |
| Registered business name | Proposal settings > Registered name; SEO settings > Legal name | Brand name only |
| Tax registration number (GSTIN) | Proposal settings > Tax registration number | Not shown |
| Tax rates | Proposal settings > Taxes | No tax line on proposals |
| Tax wording | Proposal settings > Tax note | Not shown |
| Payment terms, terms and conditions | Proposal settings | Empty unless written per proposal |
| Privacy policy, terms of use | CMS > Legal | Not published |
| Postal address | Site settings | Not shown |
| A domain mailbox | `docs/EMAIL.md` section 7 (SES) | Gmail sender |

## F. Actions and decisions required from you

| # | Needed | Why |
| --- | --- | --- |
| F1 | **Turn on 2-Step Verification for `tavqentechnologies@gmail.com` and create an app password** named "Tavqen website". Put it only into the server's `.env`. Do not send it to anyone, including me. | Gmail sending cannot work without it. |
| F2 | **Confirm the email address.** You wrote `tavqentechnologies@gmail.com`; the development database had `tavqentechnology@gmail.com`. I used yours. The production CMS must be set to the same. | A wrong Reply-To loses client replies. |
| F3 | **The production domain** (or confirmation that the site launches on an address without one), and who hosts its DNS | Still `example.com` everywhere. Needed for the site itself and TLS, not for Gmail email. |
| F4 | **AWS access** for inspection: region, the EC2 instance and its security groups | The server audit could not be done. Read-only access is enough. |
| F5 | **The database backup in Git history.** Recommended: (1) confirm whether the GitHub repository is private; (2) change the passwords of the two accounts in that file; (3) stop tracking the file; (4) decide whether to purge it from history, which rewrites history for everyone with a clone. | I will do none of this without your instruction. |
| F6 | **Approval to commit** this branch, and the branch and review process you want | Nothing is committed. |
| F7 | **Advice from an accountant and a legal adviser** on trading and quoting as an unregistered business: whether tax applies, and what the proposal terms should say | I have not assumed any legal or tax treatment. |
| F8 | **Approval, separately, for each of:** the first test email, AWS changes, production migration, deployment, the first real client email, and any DNS change | Preparing production is not permission to launch it. |

## G. Deployment checklist

**Before staging**

- [ ] F1-F4 answered; A2 handled; branch committed and reviewed
- [ ] Read-only AWS inspection done: only 80 and 443 public, SSH restricted to known addresses, port 8000 and the
      database file not reachable from outside

**Email (docs/EMAIL.md section 3)**

- [ ] 2-Step Verification on; app password created; stored only in the server `.env` (mode 600)
- [ ] `.env`: `EMAIL_PROVIDER=gmail`, From, Reply-To and team inbox all `tavqentechnologies@gmail.com`
- [ ] Site settings contact email set to the same address
- [ ] With your approval: test message to your own mailboxes arrives and shows SPF, DKIM and DMARC pass
- [ ] Someone is named to check the mailbox for bounced messages

**Staging deployment**

- [ ] Server built per `DEPLOYMENT.md`; `.env` mode 600; `CACHE_DIR` and `NUM_PROXIES` set
- [ ] Backup taken and **restored into a separate copy** to prove the restore works
- [ ] `migrate` run; `check --deploy` clean apart from the two HSTS notes
- [ ] Playwright suite and a manual pass: contact form, careers application, staff sign-in and reset, lead to proposal
      to send to accept, client portal invitation and sign-in, invoice PDF
- [ ] Nginx header fix (C5) applied and checked
- [ ] Test proposal sent to your own address: PDF attached, link opens, no registration or tax wording appears

**Launch**

- [ ] Off-site backup copy running; backup and CRM timers enabled
- [ ] Uptime check on `/api/v1/health/`
- [ ] Legal pages published; proposal terms reviewed (F7); registration and tax fields left empty
- [ ] Rollback steps in `DEPLOYMENT.md` read through by whoever deploys
- [ ] Your explicit approval to go live

## Sources

Proposal structure and terms:
https://dev.to/ovichowdhury/how-to-write-a-software-project-proposal-complete-template-guide-6dn ·
https://www.projectmanager.com/academy/how-to-make-a-project-proposal ·
https://dev.co/resources/project-scope-template.md ·
https://www.manyrequests.com/templates/software-development-proposal-template ·
https://www.red-gate.com/simple-talk/opinion/opinion-pieces/writing-outstanding-proposals/ ·
https://pandadoc.com/software-development-proposal-template ·
https://www.hellobonsai.com/proposal-template/software-development ·
https://ferdinebi.github.io/software-engineering-with-ai/pre-sales/sow-contract-drafting/ ·
https://procurement.colostate.edu/developing-statement-of-work-sow/ ·
https://atomicobject.com/client-resources/writing-software-development-contract ·
https://www.nolo.com/legal-encyclopedia/what-notices-should-be-commonly-included-software.html

Gmail (stated from Google's help pages as known; not re-fetched this session, so confirm the current limit there):
https://support.google.com/accounts/answer/185833 ·
https://support.google.com/mail/answer/22370 ·
https://support.google.com/a/answer/176600

Amazon SES (future option):
https://docs.aws.amazon.com/ses/latest/dg/getting-started-sending.html ·
https://docs.aws.amazon.com/ses/latest/DeveloperGuide/mail-from.html ·
https://docs.aws.amazon.com/ses/latest/dg/send-email-authentication-dmarc.html
