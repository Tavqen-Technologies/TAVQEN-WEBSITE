"""Amazon SES (API v2) email backend.

Credentials come from the standard AWS credential chain - on EC2 that is the
instance's IAM role, so no access keys are stored in the project. The role only
needs ``ses:SendEmail`` (and ``ses:SendRawEmail``) on the verified identity and
configuration set.

Each message is sent on its own so every recipient gets a provider message id;
the id is stored on the message object as ``provider_message_id``.
"""

from __future__ import annotations

import logging
import threading

from django.conf import settings
from django.core.mail.backends.base import BaseEmailBackend

logger = logging.getLogger(__name__)

# Errors that mean "SES will never send this message as it is" (as opposed to
# throttling or an outage, where trying again later can work).
REJECT_CODES = frozenset({
    "MessageRejected", "MailFromDomainNotVerifiedException", "BadRequestException", "NotFoundException",
    "AccountSuspendedException", "SendingPausedException", "InvalidParameterValue", "ValidationError",
    "AccessDeniedException", "AccessDenied",
})


class MailRejected(Exception):
    """The provider refused the message; retrying unchanged will not help."""


class MailUnavailable(Exception):
    """The provider could not be reached or is throttling; safe to try again later."""


_client = None
_client_lock = threading.Lock()


def ses_client():
    global _client
    if _client is None:
        with _client_lock:
            if _client is None:
                import boto3
                from botocore.config import Config

                _client = boto3.client(
                    "sesv2",
                    region_name=settings.AWS_SES_REGION or None,
                    config=Config(connect_timeout=5, read_timeout=15, retries={"max_attempts": 3, "mode": "standard"}),
                )
    return _client


class SesBackend(BaseEmailBackend):
    def send_messages(self, email_messages) -> int:
        from botocore.exceptions import BotoCoreError, ClientError

        sent = 0
        for message in email_messages or []:
            recipients = message.recipients()
            if not recipients:
                continue
            mime = message.message()
            params = {
                "FromEmailAddress": message.from_email,
                "Destination": {"ToAddresses": list(message.to)},
                "Content": {"Raw": {"Data": mime.as_bytes(policy=mime.policy.clone(linesep="\r\n"))}},
            }
            if message.cc:
                params["Destination"]["CcAddresses"] = list(message.cc)
            if message.bcc:
                params["Destination"]["BccAddresses"] = list(message.bcc)
            if settings.SES_CONFIGURATION_SET:
                params["ConfigurationSetName"] = settings.SES_CONFIGURATION_SET
            kind = getattr(message, "tavqen_kind", "")
            if kind:
                params["EmailTags"] = [{"Name": "kind", "Value": kind[:256]}]
            try:
                response = ses_client().send_email(**params)
            except ClientError as exc:
                code = exc.response.get("Error", {}).get("Code", "")
                text = exc.response.get("Error", {}).get("Message", "")[:300]
                error = MailRejected(f"{code}: {text}") if code in REJECT_CODES else MailUnavailable(f"{code}: {text}")
                if self.fail_silently:
                    logger.warning("SES send failed: %s", error)
                    continue
                raise error from exc
            except BotoCoreError as exc:  # no credentials, endpoint unreachable, timeout
                if self.fail_silently:
                    logger.warning("SES unavailable: %s", exc.__class__.__name__)
                    continue
                raise MailUnavailable(exc.__class__.__name__) from exc
            message.provider_message_id = response.get("MessageId", "")
            sent += 1
        return sent
