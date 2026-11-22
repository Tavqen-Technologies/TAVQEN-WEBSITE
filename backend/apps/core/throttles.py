from rest_framework.throttling import SimpleRateThrottle


class _IpThrottle(SimpleRateThrottle):
    """Throttle keyed on client IP regardless of authentication."""

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class SubmissionThrottle(_IpThrottle):
    scope = "submissions"


class LoginThrottle(_IpThrottle):
    scope = "login"


class PasswordResetThrottle(_IpThrottle):
    scope = "password_reset"
