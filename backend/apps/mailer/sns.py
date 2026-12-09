"""Amazon SNS message verification (signature versions 1 and 2).

A message is trusted only when
* its TopicArn is the one configured in ``SES_SNS_TOPIC_ARN``, and
* its signature verifies against a certificate served over HTTPS from an
  ``sns.<region>.amazonaws.com`` host.

The same host rule applies to SubscribeURL before it is fetched, so this
endpoint cannot be used to make the server request arbitrary URLs.
"""

from __future__ import annotations

import base64
import re
import urllib.request
from urllib.parse import urlparse

_AWS_SNS_HOST = re.compile(r"^sns\.[a-z0-9-]+\.amazonaws\.com(\.cn)?$")
_cert_cache: dict[str, object] = {}

NOTIFICATION_KEYS = ["Message", "MessageId", "Subject", "Timestamp", "TopicArn", "Type"]
SUBSCRIPTION_KEYS = ["Message", "MessageId", "SubscribeURL", "Timestamp", "Token", "TopicArn", "Type"]


class SnsError(Exception):
    pass


def is_aws_sns_url(url: str) -> bool:
    parts = urlparse(url or "")
    return parts.scheme == "https" and bool(_AWS_SNS_HOST.match(parts.hostname or "")) and parts.port in (None, 443)


def _fetch(url: str) -> bytes:
    if not is_aws_sns_url(url):
        raise SnsError("URL is not an Amazon SNS address.")
    with urllib.request.urlopen(url, timeout=5) as response:  # noqa: S310 - host validated above
        return response.read(64 * 1024)


def _public_key(cert_url: str):
    from cryptography import x509

    if cert_url not in _cert_cache:
        if not urlparse(cert_url).path.endswith(".pem"):
            raise SnsError("Unexpected certificate path.")
        if len(_cert_cache) > 16:
            _cert_cache.clear()
        _cert_cache[cert_url] = x509.load_pem_x509_certificate(_fetch(cert_url)).public_key()
    return _cert_cache[cert_url]


def canonical(message: dict) -> bytes:
    keys = NOTIFICATION_KEYS if message.get("Type") == "Notification" else SUBSCRIPTION_KEYS
    out = []
    for key in keys:
        if key in message and message[key] is not None:
            out += [key, str(message[key])]
    return ("\n".join(out) + "\n").encode("utf-8")


def verify(message: dict, expected_topic_arn: str) -> None:
    """Raises SnsError unless the message is authentic and from the expected topic."""
    from cryptography.exceptions import InvalidSignature
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import padding

    if message.get("Type") not in {"Notification", "SubscriptionConfirmation", "UnsubscribeConfirmation"}:
        raise SnsError("Unknown message type.")
    if not expected_topic_arn or message.get("TopicArn") != expected_topic_arn:
        raise SnsError("Unexpected topic.")
    version = str(message.get("SignatureVersion", ""))
    if version not in {"1", "2"}:
        raise SnsError("Unsupported signature version.")
    try:
        signature = base64.b64decode(str(message.get("Signature", "")), validate=True)
        key = _public_key(str(message.get("SigningCertURL", "")))
        key.verify(signature, canonical(message), padding.PKCS1v15(), hashes.SHA1() if version == "1" else hashes.SHA256())  # noqa: S303
    except InvalidSignature as exc:
        raise SnsError("Bad signature.") from exc
    except SnsError:
        raise
    except Exception as exc:  # malformed base64, unreachable certificate, wrong key type ...
        raise SnsError(f"Could not verify: {exc.__class__.__name__}") from exc


def confirm_subscription(message: dict) -> None:
    _fetch(str(message.get("SubscribeURL", "")))
