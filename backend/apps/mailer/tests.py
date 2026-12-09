from __future__ import annotations

import base64
import json
from unittest import mock

from django.core import mail
from django.test import TestCase, override_settings
from django.urls import reverse

from apps.accounts.models import Role, User

from . import events, sns
from . import service as mailer
from .backends import MailRejected, MailUnavailable
from .models import EmailEvent, EmailStatus, EmailSuppression, OutboundEmail

ON = dict(EMAIL_ENABLED=True, EMAIL_PROVIDER="ses", EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
          DEFAULT_FROM_EMAIL="Tavqen Technology <no-reply@mail.example.test>", EMAIL_REPLY_TO="hello@example.test")
TOPIC = "arn:aws:sns:ap-south-1:111122223333:tavqen-ses-events"


def _send(**kw):
    defaults = dict(kind="test", to="client@example.test", subject="Hello", context={"body": "Line one\n<script>x</script>"})
    return mailer.send(**{**defaults, **kw})


@override_settings(**ON)
class SendTests(TestCase):
    def test_sends_html_and_text_with_reply_to_and_logs_it(self):
        result = _send()
        self.assertTrue(result.accepted)
        msg = mail.outbox[0]
        self.assertEqual(msg.to, ["client@example.test"])
        self.assertEqual(msg.reply_to, ["hello@example.test"])
        self.assertEqual(msg.from_email, "Tavqen Technology <no-reply@mail.example.test>")
        html = msg.alternatives[0][0]
        self.assertIn("&lt;script&gt;", html)  # user text is escaped in HTML
        self.assertNotIn("<script>x", html)
        self.assertIn("Line one", msg.body)
        row = OutboundEmail.objects.get()
        self.assertEqual((row.status, row.attempts, row.kind), (EmailStatus.ACCEPTED, 1, "test"))
        self.assertIsNotNone(row.accepted_at)

    def test_one_message_per_recipient_and_duplicates_removed(self):
        _send(to=["a@example.test", "A@example.test ", "b@example.test", ""])
        self.assertEqual([m.to for m in mail.outbox], [["a@example.test"], ["b@example.test"]])
        self.assertEqual(OutboundEmail.objects.count(), 2)

    def test_idempotency_key_sends_once(self):
        _send(idempotency_key="inquiry-confirmation:7")
        again = _send(idempotency_key="inquiry-confirmation:7")
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(OutboundEmail.objects.count(), 1)
        self.assertTrue(again.accepted)  # reports the earlier successful send

    def test_failed_send_is_retried_with_same_key(self):
        with mock.patch("django.core.mail.backends.locmem.EmailBackend.send_messages", side_effect=MailUnavailable("ThrottlingException")):
            first = _send(idempotency_key="k1")
        self.assertEqual(first.status, EmailStatus.FAILED)
        self.assertFalse(first.accepted)
        second = _send(idempotency_key="k1")
        self.assertTrue(second.accepted)
        row = OutboundEmail.objects.get()
        self.assertEqual((row.status, row.attempts), (EmailStatus.ACCEPTED, 2))

    def test_provider_rejection_is_recorded_not_raised(self):
        with mock.patch("django.core.mail.backends.locmem.EmailBackend.send_messages",
                        side_effect=MailRejected("MessageRejected: Email address is not verified.")):
            result = _send()
        self.assertEqual(result.status, EmailStatus.REJECTED)
        self.assertIn("not verified", result.error)

    def test_unexpected_error_is_recorded_not_raised(self):
        with mock.patch("django.core.mail.backends.locmem.EmailBackend.send_messages", side_effect=OSError("boom")):
            result = _send()
        self.assertEqual(result.status, EmailStatus.FAILED)
        self.assertEqual(result.error, "OSError")  # no internals leaked into the log message

    def test_suppressed_address_is_not_emailed(self):
        EmailSuppression.objects.create(email="client@example.test", reason="hard_bounce")
        result = _send(to="Client@Example.test")
        self.assertEqual(result.status, EmailStatus.SUPPRESSED)
        self.assertEqual(mail.outbox, [])

    def test_header_injection_in_subject_is_neutralised(self):
        _send(subject="Hi\r\nBcc: evil@example.test")
        self.assertEqual(mail.outbox[0].subject, "Hi Bcc: evil@example.test")
        self.assertEqual(mail.outbox[0].bcc, [])

    def test_oversized_attachment_is_not_sent(self):
        with self.settings(EMAIL_MAX_ATTACHMENT_BYTES=10):
            result = _send(attachments=[("a.pdf", b"x" * 11, "application/pdf")])
        self.assertEqual(result.status, EmailStatus.FAILED)
        self.assertEqual(mail.outbox, [])

    def test_broken_template_never_raises(self):
        result = _send(template="mailer/does_not_exist")
        self.assertEqual(result.status, EmailStatus.FAILED)

    @override_settings(EMAIL_ENABLED=False)
    def test_not_configured_records_skipped(self):
        result = _send()
        self.assertFalse(result.accepted)
        self.assertEqual(OutboundEmail.objects.get().status, EmailStatus.SKIPPED)
        self.assertEqual(mail.outbox, [])

    def test_every_template_renders_both_parts(self):
        ctx = {"name": "Asha", "reference": "INQ-00001", "inquiry_type": "project inquiry", "services": "Web", "position": "Engineer",
               "email": "a@example.test", "link": "https://example.test/x", "expiry_hours": 2, "heading": "H", "rows": [("A", "B")],
               "body": "text", "provider": "ses", "cta_url": "https://example.test/y"}
        for name in ["plain", "inquiry_received", "application_received", "staff_alert", "password_reset", "test"]:
            mail.outbox.clear()
            self.assertTrue(_send(template=f"mailer/{name}", context=ctx).accepted, name)
            self.assertTrue(mail.outbox[0].body.strip(), name)
            self.assertIn("Tavqen Technology", mail.outbox[0].alternatives[0][0], name)


def ses(kind: str, message_id: str = "ses-1", **extra) -> dict:
    return {"eventType": kind, "mail": {"messageId": message_id}, **extra}


@override_settings(**ON)
class EventTests(TestCase):
    def setUp(self):
        self.email = OutboundEmail.objects.create(kind="proposal", to_email="client@example.test", from_email="x", subject="s",
                                                  status=EmailStatus.ACCEPTED, provider_message_id="ses-1")

    def test_delivery_marks_delivered(self):
        out = events.handle_ses_event(ses("Delivery", delivery={"recipients": ["client@example.test"], "timestamp": "2026-12-08T10:00:00.000Z"}), "e1")
        self.email.refresh_from_db()
        self.assertEqual((out, self.email.status), ("applied", EmailStatus.DELIVERED))
        self.assertIsNotNone(self.email.delivered_at)

    def test_permanent_bounce_suppresses_the_address(self):
        events.handle_ses_event(ses("Bounce", bounce={"bounceType": "Permanent", "bounceSubType": "General",
                                                      "bouncedRecipients": [{"emailAddress": "Client@example.test", "diagnosticCode": "550 no such user"}]}), "e2")
        self.email.refresh_from_db()
        self.assertEqual(self.email.status, EmailStatus.BOUNCED)
        self.assertTrue(mailer.is_suppressed("client@example.test"))
        self.assertEqual(_send().status, EmailStatus.SUPPRESSED)

    def test_transient_bounce_does_not_suppress(self):
        events.handle_ses_event(ses("Bounce", bounce={"bounceType": "Transient", "bouncedRecipients": [{"emailAddress": "client@example.test"}]}), "e3")
        self.email.refresh_from_db()
        self.assertEqual(self.email.status, EmailStatus.BOUNCED)
        self.assertFalse(mailer.is_suppressed("client@example.test"))

    def test_complaint_after_delivery_wins_and_suppresses(self):
        events.handle_ses_event(ses("Delivery", delivery={"recipients": ["client@example.test"]}), "e4")
        events.handle_ses_event(ses("Complaint", complaint={"complainedRecipients": [{"emailAddress": "client@example.test"}]}), "e5")
        self.email.refresh_from_db()
        self.assertEqual(self.email.status, EmailStatus.COMPLAINED)
        self.assertEqual(EmailSuppression.objects.get().reason, "complaint")

    def test_duplicate_notification_is_applied_once(self):
        payload = ses("Delivery", delivery={"recipients": ["client@example.test"]})
        self.assertEqual(events.handle_ses_event(payload, "same"), "applied")
        self.assertEqual(events.handle_ses_event(payload, "same"), "duplicate")
        self.assertEqual(EmailEvent.objects.count(), 1)

    def test_delivery_never_overrides_a_bounce(self):
        events.handle_ses_event(ses("Bounce", bounce={"bounceType": "Permanent", "bouncedRecipients": [{"emailAddress": "client@example.test"}]}), "e6")
        events.handle_ses_event(ses("Delivery", delivery={"recipients": ["client@example.test"]}), "e7")
        self.email.refresh_from_db()
        self.assertEqual(self.email.status, EmailStatus.BOUNCED)

    def test_unknown_message_and_ignored_types(self):
        self.assertEqual(events.handle_ses_event(ses("Delivery", "other", delivery={"recipients": ["x@example.test"]}), "e8"), "unmatched")
        self.assertEqual(events.handle_ses_event(ses("Open"), "e9"), "ignored")
        self.assertEqual(events.handle_ses_event({}, "e10"), "ignored")


def signed_message(key, **fields) -> dict:
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import padding

    message = {"Type": "Notification", "MessageId": "m-1", "TopicArn": TOPIC, "Timestamp": "2026-12-08T10:00:00.000Z",
               "SignatureVersion": "2", "SigningCertURL": "https://sns.ap-south-1.amazonaws.com/SimpleNotificationService-abc.pem",
               "Message": json.dumps(ses("Delivery", delivery={"recipients": ["client@example.test"]})), **fields}
    message["Signature"] = base64.b64encode(key.sign(sns.canonical(message), padding.PKCS1v15(), hashes.SHA256())).decode()
    return message


@override_settings(**ON, SES_SNS_TOPIC_ARN=TOPIC)
class WebhookTests(TestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        from cryptography.hazmat.primitives.asymmetric import rsa

        cls.key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        cls.other_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)

    def setUp(self):
        sns._cert_cache.clear()
        sns._cert_cache["https://sns.ap-south-1.amazonaws.com/SimpleNotificationService-abc.pem"] = self.key.public_key()
        self.url = reverse("webhook-ses")
        self.email = OutboundEmail.objects.create(kind="proposal", to_email="client@example.test", from_email="x", subject="s",
                                                  status=EmailStatus.ACCEPTED, provider_message_id="ses-1")

    def post(self, message):
        return self.client.post(self.url, data=json.dumps(message), content_type="text/plain; charset=UTF-8")

    def test_valid_signed_notification_updates_status(self):
        response = self.post(signed_message(self.key))
        self.assertEqual(response.status_code, 200)
        self.email.refresh_from_db()
        self.assertEqual(self.email.status, EmailStatus.DELIVERED)

    def test_forged_signature_is_refused(self):
        self.assertEqual(self.post(signed_message(self.other_key)).status_code, 403)
        self.email.refresh_from_db()
        self.assertEqual(self.email.status, EmailStatus.ACCEPTED)

    def test_tampered_message_is_refused(self):
        message = signed_message(self.key)
        message["Message"] = json.dumps(ses("Bounce", bounce={"bounceType": "Permanent", "bouncedRecipients": [{"emailAddress": "client@example.test"}]}))
        self.assertEqual(self.post(message).status_code, 403)
        self.assertFalse(EmailSuppression.objects.exists())

    def test_other_topic_is_refused(self):
        self.assertEqual(self.post(signed_message(self.key, TopicArn=TOPIC + "-other")).status_code, 403)

    def test_certificate_must_come_from_amazon_sns(self):
        for bad in ["https://evil.example.test/cert.pem", "http://sns.ap-south-1.amazonaws.com/x.pem",
                    "https://sns.ap-south-1.amazonaws.com.evil.test/x.pem", "https://sns.ap-south-1.amazonaws.com:8443/x.pem"]:
            self.assertFalse(sns.is_aws_sns_url(bad), bad)
            with mock.patch("urllib.request.urlopen") as fetch:
                self.assertEqual(self.post(signed_message(self.key, SigningCertURL=bad)).status_code, 403)
                fetch.assert_not_called()

    def test_subscription_confirmation_only_fetches_amazon_urls(self):
        good = signed_message(self.key, Type="SubscriptionConfirmation", Token="t", Message="confirm",
                              SubscribeURL="https://sns.ap-south-1.amazonaws.com/?Action=ConfirmSubscription&Token=t")
        with mock.patch.object(sns, "_fetch", return_value=b"") as fetch:
            self.assertEqual(self.post(good).status_code, 200)
            fetch.assert_called_once()
        bad = signed_message(self.key, Type="SubscriptionConfirmation", Token="t", Message="confirm",
                             SubscribeURL="https://169.254.169.254/latest/meta-data/")
        with mock.patch("urllib.request.urlopen") as fetch:
            self.assertEqual(self.post(bad).status_code, 502)
            fetch.assert_not_called()

    def test_garbage_and_get_are_refused(self):
        self.assertEqual(self.client.post(self.url, data="not json", content_type="text/plain").status_code, 400)
        self.assertEqual(self.client.get(self.url).status_code, 405)

    @override_settings(SES_SNS_TOPIC_ARN="")
    def test_disabled_without_topic(self):
        self.assertEqual(self.post(signed_message(self.key)).status_code, 404)


@override_settings(**ON)
class StaffApiTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user("admin@example.test", "a-long-passphrase-1", role=Role.ADMIN)
        self.editor = User.objects.create_user("editor@example.test", "a-long-passphrase-1", role=Role.EDITOR)
        self.client_user = User.objects.create_user("client@example.test", "a-long-passphrase-1", role=Role.CLIENT)
        _send()

    def test_log_needs_permission(self):
        url = reverse("admin-email-log-list")
        self.assertIn(self.client.get(url).status_code, (401, 403))
        for user in (self.editor, self.client_user):
            self.client.force_login(user)
            self.assertEqual(self.client.get(url).status_code, 403)
        self.client.force_login(self.admin)
        data = self.client.get(url).json()
        self.assertEqual(data["results"][0]["to_email"], "client@example.test")
        self.assertNotIn("body", data["results"][0])

    def test_suppression_list_management_is_audited(self):
        self.client.force_login(self.admin)
        url = reverse("admin-email-suppression-list")
        created = self.client.post(url, {"email": "Person@Example.test", "note": "asked us to stop"}, content_type="application/json")
        self.assertEqual(created.status_code, 201, created.content)
        self.assertEqual(created.json()["reason"], "manual")
        self.assertTrue(mailer.is_suppressed("person@example.test"))
        self.assertEqual(self.client.delete(f"{url}{created.json()['id']}/").status_code, 204)
        self.assertFalse(mailer.is_suppressed("person@example.test"))

    def test_status_summary_has_no_secrets(self):
        self.client.force_login(self.admin)
        data = self.client.get(reverse("admin-email-status")).json()
        self.assertEqual(data["provider"], "ses")
        self.assertFalse(any("secret" in k or "password" in k or "key" in k for k in data))


class SesBackendTests(TestCase):
    """The SES backend against a stubbed client (no network, no AWS account)."""

    def _message(self):
        from django.core.mail import EmailMultiAlternatives

        m = EmailMultiAlternatives("Subject", "text", "Tavqen <no-reply@mail.example.test>", ["to@example.test"], reply_to=["hello@example.test"])
        m.attach_alternative("<p>html</p>", "text/html")
        m.attach("p.pdf", b"%PDF-1.4", "application/pdf")
        m.tavqen_kind = "proposal"
        return m

    @override_settings(SES_CONFIGURATION_SET="tavqen-transactional", AWS_SES_REGION="ap-south-1")
    def test_sends_raw_mime_with_configuration_set(self):
        from .backends import SesBackend

        fake = mock.Mock()
        fake.send_email.return_value = {"MessageId": "0100-abc"}
        message = self._message()
        with mock.patch("apps.mailer.backends.ses_client", return_value=fake):
            self.assertEqual(SesBackend().send_messages([message]), 1)
        kwargs = fake.send_email.call_args.kwargs
        self.assertEqual(kwargs["ConfigurationSetName"], "tavqen-transactional")
        self.assertEqual(kwargs["Destination"], {"ToAddresses": ["to@example.test"]})
        raw = kwargs["Content"]["Raw"]["Data"]
        self.assertIn(b"Reply-To: hello@example.test", raw)
        self.assertIn(b"application/pdf", raw)
        self.assertEqual(message.provider_message_id, "0100-abc")

    def test_maps_provider_errors(self):
        from botocore.exceptions import ClientError, EndpointConnectionError

        from .backends import SesBackend

        fake = mock.Mock()
        with mock.patch("apps.mailer.backends.ses_client", return_value=fake):
            fake.send_email.side_effect = ClientError({"Error": {"Code": "MessageRejected", "Message": "Email address is not verified."}}, "SendEmail")
            with self.assertRaises(MailRejected):
                SesBackend().send_messages([self._message()])
            fake.send_email.side_effect = ClientError({"Error": {"Code": "TooManyRequestsException", "Message": "slow down"}}, "SendEmail")
            with self.assertRaises(MailUnavailable):
                SesBackend().send_messages([self._message()])
            fake.send_email.side_effect = EndpointConnectionError(endpoint_url="https://email.ap-south-1.amazonaws.com")
            with self.assertRaises(MailUnavailable):
                SesBackend().send_messages([self._message()])


class GmailProviderTests(TestCase):
    """EMAIL_PROVIDER=gmail: a Gmail mailbox with an app password, never a spoofed sender."""

    BOX = "business.mailbox@gmail.com"

    def cfg(self, **over):
        from config.email_providers import gmail_settings

        kw = {"user": self.BOX, "app_password": "abcd efgh ijkl mnop", "from_email": f"Tavqen Technology <{self.BOX}>", **over}
        return gmail_settings(**kw)

    def test_preset_uses_gmail_over_starttls_and_strips_password_spaces(self):
        cfg = self.cfg()
        self.assertEqual((cfg["EMAIL_HOST"], cfg["EMAIL_PORT"], cfg["EMAIL_USE_TLS"], cfg["EMAIL_USE_SSL"]), ("smtp.gmail.com", 587, True, False))
        self.assertEqual(cfg["EMAIL_HOST_PASSWORD"], "abcdefghijklmnop")
        self.assertEqual(cfg["EMAIL_HOST_USER"], self.BOX)

    def test_from_address_must_be_the_mailbox_itself(self):
        from config.email_providers import EmailConfigError

        for sender in ["Tavqen Technology <no-reply@tavqen.example>", "someone.else@gmail.com", ""]:
            with self.assertRaises(EmailConfigError):
                self.cfg(from_email=sender)

    def test_account_password_or_missing_values_are_refused(self):
        from config.email_providers import EmailConfigError

        for bad in [dict(app_password="MyRealPassword!1"), dict(app_password=""), dict(user="business.mailbox"), dict(user="x@example.com")]:
            with self.assertRaises(EmailConfigError):
                self.cfg(**bad)

    @override_settings(**{**ON, "EMAIL_PROVIDER": "gmail", "EMAIL_DAILY_LIMIT": 2})
    def test_daily_limit_stops_sending_before_the_mailbox_is_blocked(self):
        result = _send(to=["a@example.test", "b@example.test", "c@example.test"])
        self.assertEqual([e.status for e in result.emails], [EmailStatus.ACCEPTED, EmailStatus.ACCEPTED, EmailStatus.FAILED])
        self.assertIn("Daily sending limit", result.emails[2].error)
        self.assertEqual(len(mail.outbox), 2)
        self.assertEqual(_send(to="d@example.test").status, EmailStatus.FAILED)  # still closed on the next call
        self.assertEqual(OutboundEmail.objects.filter(provider="gmail").count(), 4)
