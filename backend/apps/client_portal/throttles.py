"""Per-IP rate limits for client authentication and invitation endpoints
(separate scopes from the CMS so one cannot exhaust the other)."""

from apps.core.throttles import _IpThrottle


class ClientLoginThrottle(_IpThrottle):
    scope = "client_login"


class ClientInvitationThrottle(_IpThrottle):
    scope = "client_invitation"


class ClientPasswordResetThrottle(_IpThrottle):
    scope = "client_password_reset"


class ClientInviteSendThrottle(_IpThrottle):
    """Sending invitations (staff and organization owners)."""

    scope = "client_invite_send"
