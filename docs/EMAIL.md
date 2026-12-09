# Email: sending service, configuration plan and operations

All email the platform sends goes through one service, `backend/apps/mailer/`.
It is transactional only (confirmations, alerts, invitations, password resets,
proposals, invoices). There is no marketing or bulk sending, and none should be
added without consent records and unsubscribe handling.

> **Status on 2026-12-08.** The business email is `tavqentechnologies@gmail.com`
> and there is no verified sending domain. **Current plan: send through that
> Gmail mailbox** (section 3). Amazon SES is kept as a later option for when a
> domain mailbox exists (section 7). Nothing has been configured on a server,
> no real email has been sent, and no DNS or AWS setting has been changed.

## 1. How it works

| Piece | Where | Notes |
| --- | --- | --- |
| Send API | `apps/mailer/service.py: send()` | One message per recipient, never raises, returns `accepted` / `status` / `error` |
| Gmail provider | `config/email_providers.py` | SMTP to `smtp.gmail.com:587` over STARTTLS with a Google app password |
| SES provider | `apps/mailer/backends.py` | Future option, for a verified domain only |
| Log | `OutboundEmail` | Recipient, subject, status, request id. Bodies are **not** stored |
| Suppression | `EmailSuppression` | Addresses the site will not email again |
| Daily limit | `EMAIL_DAILY_LIMIT` | Stops sending before Google suspends the mailbox |
| Admin | `/admin/email-log` | Log, 24-hour usage, block list |
| Test | `manage.py send_test_email <address>` | One message through the configured provider |

Statuses: `queued`, `accepted`, `delivered`, `bounced`, `complained`,
`rejected`, `failed`, `suppressed`, `skipped`.

**With Gmail the furthest status is `accepted`:** Gmail took the message. Gmail
does not tell the site whether it was delivered. A message that cannot be
delivered comes back to the mailbox as a "Mail Delivery Subsystem" email, which
a person has to read. `accepted` is never shown as "delivered".

Every automatic email carries an idempotency key, so a retried request or a
double click cannot send the same message twice.

## 2. Emails the platform sends

| Trigger | To | Reply-To |
| --- | --- | --- |
| Contact / project inquiry | Team inbox | The person who wrote |
| Contact / project inquiry | The sender | Business mailbox |
| Job application | Team inbox | The applicant |
| Job application | The applicant | Business mailbox |
| Staff password reset | The staff member | - |
| Lead assigned, follow-up reminder | Assigned staff | - |
| Proposal sent or resent (+ PDF) | The client | Business mailbox |
| Proposal accepted, rejected, question | Staff | - |
| Client portal invitation, password reset, notifications, invoices | The client user | Business mailbox |

## 3. Gmail sending (current plan)

### Why an app password over SMTP

| Option | Verdict |
| --- | --- |
| **Gmail SMTP + app password** | **Chosen.** Works for a personal `@gmail.com` account, needs no Google Cloud project, and the password can be revoked on its own without changing the account password. |
| Gmail API with OAuth | Not suitable yet. For a personal Gmail account the app stays in Google's "testing" mode, where the sign-in expires every 7 days, unless the app goes through Google's verification. Worth revisiting with Google Workspace. |
| Amazon SES sending "from" the Gmail address | **Not allowed.** SES can only send for a domain you control. Mail claiming to be from `gmail.com` that did not come from Google fails Gmail's own DMARC policy and is rejected or marked as spam. The application refuses to start with that combination. |

Mail sent this way is sent **by Google as that mailbox**, so SPF, DKIM and
DMARC pass without any DNS record. No DNS change is needed for this plan.

### What you do (once, in the Google account)

1. Sign in to `tavqentechnologies@gmail.com` and turn on **2-Step
   Verification** (Google Account > Security). App passwords do not exist
   without it.
2. Open **App passwords** (https://myaccount.google.com/apppasswords), create
   one named "Tavqen website". Google shows 16 letters once.
3. Put it straight into the server's `backend/.env`. Do not email it, paste it
   into chat, or commit it.

### Configuration (`backend/.env` on the server, mode 600)

```ini
EMAIL_PROVIDER=gmail
EMAIL_HOST_USER=tavqentechnologies@gmail.com
EMAIL_HOST_PASSWORD=<the 16-letter app password>
DEFAULT_FROM_EMAIL=Tavqen Technology <tavqentechnologies@gmail.com>
EMAIL_REPLY_TO=tavqentechnologies@gmail.com
NOTIFY_EMAILS=tavqentechnologies@gmail.com
# EMAIL_DAILY_LIMIT=300
```

Also set **Site settings > Contact email** in the CMS to
`tavqentechnologies@gmail.com` (it is shown on the site and in email footers).

The application checks this at startup and refuses to run if: the password is
not a 16-letter app password (so the real account password is never stored),
the user is not a full Gmail address, or the From address is anything other
than the mailbox itself.

### Limits you should know

* **About 500 recipients per rolling 24 hours** for a free Gmail account. Over
  that, Google blocks sending from the whole mailbox for up to a day, including
  mail you write by hand. The application stops at `EMAIL_DAILY_LIMIT` (300 by
  default) and records further messages as `failed`.
* **The From address is a Gmail address.** Clients see
  `Tavqen Technology <tavqentechnologies@gmail.com>`. That is honest and it
  works; a domain address looks more established and is the reason to move to
  section 7 later.
* **No automatic bounce handling.** Check the mailbox for "Mail Delivery
  Subsystem" messages and block those addresses in `/admin/email-log`.
* **Team alerts are sent from the mailbox to itself.** They arrive in the inbox
  as normal; Gmail may also show them under Sent.
* **Anyone with the app password can send mail as the business.** It lives only
  in `.env` (mode 600, owned by the service user). Revoke it from the Google
  account immediately if the server is ever compromised.

### Verification (needs your approval, uses only your own mailboxes)

1. `manage.py send_test_email tavqentechnologies@gmail.com` → arrives, log
   shows `accepted`.
2. The same to one other mailbox you own on a different provider. In Gmail's
   "Show original": SPF, DKIM and DMARC all `PASS`.
3. Submit the contact form on staging with your own address: the team alert and
   the confirmation both arrive, and replying to the alert addresses the sender.
4. Send a test proposal to your own address: the PDF is attached and the secure
   link opens.

Never test with real client addresses.

## 4. Other settings

| Variable | Meaning |
| --- | --- |
| `EMAIL_PROVIDER` | `gmail`, `ses`, `smtp`, `console`, `none`. Unset = nothing is sent and each attempt is logged as `skipped` |
| `EMAIL_MAX_ATTACHMENT_BYTES` | 7 MB. A larger proposal PDF is left out and the email carries only the secure link |
| `PASSWORD_RESET_TIMEOUT` | 7200 seconds |

## 5. Operations

* **Something did not arrive:** `/admin/email-log`, search the address. The
  error column holds the reason. `SMTPAuthenticationError` means the app
  password was revoked or mistyped.
* **"Daily sending limit reached":** wait, or raise `EMAIL_DAILY_LIMIT`
  (never above 450).
* **An address bounced:** block it in `/admin/email-log`.
* Each log row carries the request id that also appears in the application log.

## 6. Information that must be added later

None of this exists today and none of it has been invented. Each field is
empty and optional, and the documents are complete without it.

| Item | Where it goes when it exists |
| --- | --- |
| Registered business name | Proposal settings > Registered name; SEO settings > Legal name |
| Tax registration (GSTIN) | Proposal settings > Tax registration number |
| Tax rates | Proposal settings > Taxes. With none configured, proposals show no tax line at all |
| Tax wording | Proposal settings > Tax note |
| Terms and conditions, payment terms | Proposal settings (defaults) |
| Privacy policy, terms of use | CMS > Legal |
| Postal address | Site settings |

Until then, proposals and emails carry the brand name "Tavqen Technology" only.
They do not say "registered", "Pvt Ltd" or similar, and show no tax number.

## 7. Future option: Amazon SES with a domain mailbox

Do this only after the business has its own domain **and** a mailbox on it
(for example `hello@<domain>`). Nothing here is applied.

1. Create the SES domain identity (Easy DKIM), a custom MAIL FROM
   `mail.<domain>`, a configuration set publishing to an SNS topic, and attach
   a send-only policy to the EC2 instance role. No access keys.
2. Request SES production access. A new account is in the sandbox: verified
   recipients only, 200 messages a day.
3. DNS records to add (the root `MX` and root SPF are never touched):

| Type | Name | Value |
| --- | --- | --- |
| CNAME ×3 | `<token>._domainkey.<domain>` | `<token>.dkim.amazonses.com` |
| MX | `mail.<domain>` | `10 feedback-smtp.<region>.amazonses.com` |
| TXT | `mail.<domain>` | `"v=spf1 include:amazonses.com ~all"` |
| TXT | `_dmarc.<domain>` | `"v=DMARC1; p=none; rua=mailto:<mailbox>; adkim=r; aspf=r"` (only if none exists) |

4. Switch `.env` to `EMAIL_PROVIDER=ses`, `AWS_SES_REGION`,
   `SES_CONFIGURATION_SET`, `SES_SNS_TOPIC_ARN`, and a From address on the
   domain. The site then gets real `delivered` / `bounced` / `complained`
   statuses and automatic suppression through `POST /api/v1/webhooks/ses/`.

## Sources

* Google: app passwords, https://support.google.com/accounts/answer/185833
* Google: Gmail sending limits, https://support.google.com/mail/answer/22370
* Google: send email from a printer, scanner or app (SMTP settings), https://support.google.com/a/answer/176600
* https://docs.aws.amazon.com/ses/latest/dg/getting-started-sending.html
* https://docs.aws.amazon.com/ses/latest/DeveloperGuide/mail-from.html
* https://docs.aws.amazon.com/ses/latest/dg/send-email-authentication-dmarc.html

The Google limits and settings above are stated from Google's published help
pages as I know them; they were not re-fetched in this session. Confirm the
current sending limit on the page linked before relying on the exact number.
