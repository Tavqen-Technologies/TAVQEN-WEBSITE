"""
Django settings for the Tavqen Technology website.

All environment-specific values are read from environment variables (optionally
loaded from ``backend/.env``). See ENVIRONMENT.md for the full reference.
"""

from __future__ import annotations

import os
import re
from datetime import timedelta  # noqa: F401  (kept for future token settings)
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def env(name: str, default: str | None = None) -> str | None:
    return os.environ.get(name, default)


def env_bool(name: str, default: bool = False) -> bool:
    value = os.environ.get(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def env_list(name: str, default: str = "") -> list[str]:
    raw = os.environ.get(name, default)
    return [item.strip() for item in raw.split(",") if item.strip()]


def env_int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, default))
    except (TypeError, ValueError):
        return default


DJANGO_ENV = env("DJANGO_ENV", "development")
IS_PRODUCTION = DJANGO_ENV == "production"
DEBUG = env_bool("DJANGO_DEBUG", not IS_PRODUCTION)

SECRET_KEY = env("DJANGO_SECRET_KEY")
if not SECRET_KEY:
    if IS_PRODUCTION:
        raise ImproperlyConfigured("DJANGO_SECRET_KEY must be set in production.")
    SECRET_KEY = "dev-insecure-key-change-me-0123456789abcdefghijklmnopqrstuvwxyz"

ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,testserver")
CSRF_TRUSTED_ORIGINS = env_list(
    "DJANGO_CSRF_TRUSTED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
)

# Public URL of the site (used for sitemap, canonical URLs, email links).
SITE_URL = (env("SITE_URL", "http://localhost:5173") or "").rstrip("/")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "django_filters",
    "drf_spectacular",
    "corsheaders",
    "apps.core",
    "apps.mailer",
    "apps.accounts",
    "apps.audit",
    "apps.media_library",
    "apps.cms",
    "apps.services",
    "apps.products",
    "apps.projects",
    "apps.team",
    "apps.careers",
    "apps.inquiries",
    "apps.seo",
    "apps.client_portal",
    "apps.crm",
    "apps.proposals",
]

MIDDLEWARE = [
    # Correlation ID for logs, responses and outgoing email (X-Request-ID).
    "apps.mailer.context.RequestIdMiddleware",
    "django.middleware.security.SecurityMiddleware",
    # CMS-managed 301/302/410 redirects, applied before the SPA or API.
    "apps.seo.redirects.RedirectMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"

# ---------------------------------------------------------------------------
# Database — SQLite (see DATABASE.md). Path is configurable so that production
# can keep the file on a persistent disk outside the code checkout.
# ---------------------------------------------------------------------------
SQLITE_PATH = Path(env("SQLITE_PATH", str(BASE_DIR / "db.sqlite3")))
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": SQLITE_PATH,
        "OPTIONS": {
            # Wait for locks instead of failing immediately.
            "timeout": env_int("SQLITE_TIMEOUT", 20),
            # Take the write lock at BEGIN to avoid "database is locked" upgrades.
            "transaction_mode": "IMMEDIATE",
            # WAL allows concurrent readers during writes.
            "init_command": (
                "PRAGMA journal_mode=WAL;"
                "PRAGMA synchronous=NORMAL;"
                "PRAGMA foreign_keys=ON;"
                "PRAGMA busy_timeout=20000;"
            ),
        },
        "TEST": {"NAME": None},  # in-memory, isolated test database
    }
}
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

AUTH_USER_MODEL = "accounts.User"
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 10}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

import sys  # noqa: E402

TESTING = len(sys.argv) > 1 and sys.argv[1] == "test"
if TESTING:
    # Fast hashing for the test suite only.
    PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]

LANGUAGE_CODE = "en-us"
TIME_ZONE = env("DJANGO_TIME_ZONE", "UTC")
USE_I18N = True
USE_TZ = True

# ---------------------------------------------------------------------------
# Static & media
# ---------------------------------------------------------------------------
STATIC_URL = "/static/"
STATIC_ROOT = Path(env("STATIC_ROOT", str(BASE_DIR / "staticfiles")))
MEDIA_URL = "/media/"
MEDIA_ROOT = Path(env("MEDIA_ROOT", str(BASE_DIR / "media")))
# Confidential uploads (résumés). Never served by the web server directly.
PRIVATE_MEDIA_ROOT = Path(env("PRIVATE_MEDIA_ROOT", str(BASE_DIR / "private_media")))
# Built React app (used to inject per-page SEO metadata into index.html).
FRONTEND_DIST = Path(env("FRONTEND_DIST", str(BASE_DIR.parent / "website" / "dist")))

FILE_UPLOAD_MAX_MEMORY_SIZE = 2 * 1024 * 1024
DATA_UPLOAD_MAX_MEMORY_SIZE = 12 * 1024 * 1024
FILE_UPLOAD_PERMISSIONS = 0o640
FILE_UPLOAD_DIRECTORY_PERMISSIONS = 0o750

MEDIA_MAX_IMAGE_BYTES = env_int("MEDIA_MAX_IMAGE_BYTES", 10 * 1024 * 1024)
RESUME_MAX_BYTES = env_int("RESUME_MAX_BYTES", 5 * 1024 * 1024)

# Client Portal. Files are stored under PRIVATE_MEDIA_ROOT/client_portal and only served
# through authorised download endpoints. Keep the limits below nginx client_max_body_size (12m).
CLIENT_PORTAL_URL = (env("CLIENT_PORTAL_URL", "") or SITE_URL).rstrip("/")
CLIENT_INVITATION_EXPIRY_HOURS = env_int("CLIENT_INVITATION_EXPIRY_HOURS", 48)
CLIENT_DOCUMENT_MAX_BYTES = env_int("CLIENT_DOCUMENT_MAX_BYTES", 10 * 1024 * 1024)
CLIENT_ATTACHMENT_MAX_BYTES = env_int("CLIENT_ATTACHMENT_MAX_BYTES", 5 * 1024 * 1024)
# Clients may reopen a resolved/closed support request for this many days.
CLIENT_TICKET_REOPEN_DAYS = env_int("CLIENT_TICKET_REOPEN_DAYS", 30)
# Default text prefilled on new invoices (bank details etc.). Shown to clients; never a gateway.
CLIENT_DEFAULT_PAYMENT_INSTRUCTIONS = (env("CLIENT_DEFAULT_PAYMENT_INSTRUCTIONS", "") or "").replace("\\n", "\n")  # write line breaks as \n in .env
# Days before the due date when invoice reminders are sent (manage.py client_portal_reminders).
CLIENT_INVOICE_REMINDER_DAYS = env_int("CLIENT_INVOICE_REMINDER_DAYS", 3)

# Lead management (CRM). Business time zone for CRM dates ("today", overdue follow-ups).
# Timestamps stay stored in UTC; the site-wide TIME_ZONE above is not changed.
CRM_TIME_ZONE = env("CRM_TIME_ZONE", "Asia/Kolkata")

# ---------------------------------------------------------------------------
# REST framework
# ---------------------------------------------------------------------------
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.AllowAny"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": [
        "rest_framework.parsers.JSONParser",
        "rest_framework.parsers.MultiPartParser",
        "rest_framework.parsers.FormParser",
    ],
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],
    "DEFAULT_PAGINATION_CLASS": "apps.core.pagination.StandardPagination",
    "PAGE_SIZE": 24,
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "EXCEPTION_HANDLER": "apps.core.exceptions.api_exception_handler",
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {
        "anon": env("THROTTLE_ANON", "600/hour"),
        "user": env("THROTTLE_USER", "5000/hour"),
        "login": env("THROTTLE_LOGIN", "10/hour"),
        "password_reset": env("THROTTLE_PASSWORD_RESET", "5/hour"),
        "submissions": env("THROTTLE_SUBMISSIONS", "10/hour"),
        # Client Portal (separate scopes from the CMS).
        "client_login": env("THROTTLE_CLIENT_LOGIN", "10/hour"),
        "client_invitation": env("THROTTLE_CLIENT_INVITATION", "20/hour"),
        "client_password_reset": env("THROTTLE_CLIENT_PASSWORD_RESET", "5/hour"),
        "client_invite_send": env("THROTTLE_CLIENT_INVITE_SEND", "30/hour"),
        # Proposals: public client link (view/PDF), client responses & comments, staff sends.
        "proposal_access": env("THROTTLE_PROPOSAL_ACCESS", "120/hour"),
        "proposal_response": env("THROTTLE_PROPOSAL_RESPONSE", "20/hour"),
        "proposal_send": env("THROTTLE_PROPOSAL_SEND", "60/hour"),
    },
    "TEST_REQUEST_DEFAULT_FORMAT": "json",
    # Rate limits are keyed on the client IP. Behind nginx the address is the LAST entry of
    # X-Forwarded-For (appended by our proxy); without this a client could send its own
    # X-Forwarded-For header and get a fresh rate-limit bucket on every request.
    "NUM_PROXIES": env_int("NUM_PROXIES", 1) if IS_PRODUCTION else None,
}
if DEBUG:
    REST_FRAMEWORK["DEFAULT_RENDERER_CLASSES"].append("rest_framework.renderers.BrowsableAPIRenderer")

SPECTACULAR_SETTINGS = {
    "TITLE": "Tavqen Technology API",
    "DESCRIPTION": "Public content API, form submission API and CMS administration API.",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    # The schema lists every administration endpoint: outside development only signed-in system administrators may read it.
    "SERVE_PERMISSIONS": ["rest_framework.permissions.AllowAny" if DEBUG else "rest_framework.permissions.IsAdminUser"],
    "COMPONENT_SPLIT_REQUEST": True,
    "ENUM_NAME_OVERRIDES": {
        "PublicationStatusEnum": "apps.core.models.PublicationStatus",
        "InquiryStatusEnum": "apps.inquiries.models.ProjectInquiry.Status",
        "ApplicationStatusEnum": "apps.careers.models.JobApplication.Status",
        # Lead management (CRM) and proposals.
        "LeadStatusEnum": "apps.crm.models.LeadStatus",
        "LeadSourceEnum": "apps.crm.models.LeadSource",
        "LeadPriorityEnum": "apps.crm.models.LeadPriority",
        "LeadActivityKindEnum": "apps.crm.models.LeadActivity.Kind",
        "FollowUpStatusEnum": "apps.crm.models.FollowUp.Status",
        "ProjectTypeEnum": "apps.inquiries.models.ProjectInquiry.ProjectType",
        "ProposalStatusEnum": "apps.proposals.models.ProposalStatus",
        "LineItemCategoryEnum": "apps.proposals.models.LineItemCategory",
        "DiscountTypeEnum": "apps.proposals.models.DiscountType",
        "ResponseDecisionEnum": "apps.proposals.models.ResponseDecision",
    },
}

# Rate limiting stores its counters in the cache. With several Gunicorn workers an
# in-memory cache is per process (limits multiply by the worker count and reset on
# reload), so production should set CACHE_DIR to a directory shared by all workers.
CACHE_DIR = env("CACHE_DIR", "")
if CACHE_DIR:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.filebased.FileBasedCache",
            "LOCATION": CACHE_DIR,
            "OPTIONS": {"MAX_ENTRIES": 20000},
        }
    }
else:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
            "LOCATION": "tavqen",
        }
    }

# ---------------------------------------------------------------------------
# CORS — only needed when the frontend is served from a different origin.
# ---------------------------------------------------------------------------
CORS_ALLOWED_ORIGINS = env_list("CORS_ALLOWED_ORIGINS", "")
CORS_ALLOW_CREDENTIALS = True

# ---------------------------------------------------------------------------
# Sessions / cookies / security
# ---------------------------------------------------------------------------
SESSION_COOKIE_AGE = env_int("SESSION_COOKIE_AGE", 60 * 60 * 12)
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_HTTPONLY = False  # the SPA reads it to send X-CSRFToken
SESSION_COOKIE_NAME = "tavqen_session"
CSRF_COOKIE_NAME = "csrftoken"
X_FRAME_OPTIONS = "DENY"
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "strict-origin-when-cross-origin"
SECURE_CROSS_ORIGIN_OPENER_POLICY = "same-origin"

if IS_PRODUCTION:
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_SSL_REDIRECT = env_bool("DJANGO_SECURE_SSL_REDIRECT", True)
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SECURE_HSTS_SECONDS = env_int("DJANGO_HSTS_SECONDS", 60 * 60 * 24 * 30)
    SECURE_HSTS_INCLUDE_SUBDOMAINS = env_bool("DJANGO_HSTS_INCLUDE_SUBDOMAINS", False)
    SECURE_HSTS_PRELOAD = env_bool("DJANGO_HSTS_PRELOAD", False)
    USE_X_FORWARDED_HOST = env_bool("DJANGO_USE_X_FORWARDED_HOST", False)
    # Health checks from the load balancer/nginx over plain HTTP on localhost.
    SECURE_REDIRECT_EXEMPT = [r"^api/v1/health/$"]

# ---------------------------------------------------------------------------
# Email (transactional only) - see docs/EMAIL.md
#
# EMAIL_PROVIDER: gmail   A Gmail mailbox over SMTP with a Google app password (current setup:
#                         the business has no verified sending domain yet). From = that mailbox.
#                 ses     Amazon SES API v2, for a verified domain (future option). Credentials
#                         come from the EC2 instance role; no keys are stored here. SES must never
#                         be used to send "from" a gmail.com address.
#                 smtp    Any other SMTP server (EMAIL_HOST, ...).
#                 console Print emails to the log (development).
#                 none    Send nothing; workflows still run and record "not sent".
# Default: smtp when EMAIL_HOST is set (backwards compatible), otherwise none.
# ---------------------------------------------------------------------------
EMAIL_HOST = env("EMAIL_HOST", "")
EMAIL_PROVIDER = (env("EMAIL_PROVIDER", "") or ("smtp" if EMAIL_HOST else "none")).strip().lower()
if EMAIL_PROVIDER not in {"gmail", "ses", "smtp", "console", "none"}:
    raise ImproperlyConfigured("EMAIL_PROVIDER must be gmail, ses, smtp, console or none.")
EMAIL_ENABLED = EMAIL_PROVIDER != "none"
EMAIL_TIMEOUT = 15
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", "Tavqen Technology <no-reply@localhost>")
if EMAIL_PROVIDER == "gmail":
    from .email_providers import GMAIL_DEFAULT_DAILY_LIMIT, EmailConfigError, gmail_settings

    try:
        _gmail = gmail_settings(env("EMAIL_HOST_USER", ""), env("EMAIL_HOST_PASSWORD", ""), DEFAULT_FROM_EMAIL)
    except EmailConfigError as exc:
        raise ImproperlyConfigured(str(exc)) from exc
    EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
    EMAIL_HOST, EMAIL_PORT, EMAIL_USE_TLS, EMAIL_USE_SSL = _gmail["EMAIL_HOST"], _gmail["EMAIL_PORT"], _gmail["EMAIL_USE_TLS"], _gmail["EMAIL_USE_SSL"]
    EMAIL_HOST_USER, EMAIL_HOST_PASSWORD = _gmail["EMAIL_HOST_USER"], _gmail["EMAIL_HOST_PASSWORD"]
elif EMAIL_PROVIDER == "ses":
    EMAIL_BACKEND = "apps.mailer.backends.SesBackend"
    if re.search(r"@(gmail|googlemail|yahoo|outlook|hotmail)\.", DEFAULT_FROM_EMAIL, re.I):
        raise ImproperlyConfigured("SES may only send from a domain you own and have verified, not from a public mailbox provider's address.")
elif EMAIL_PROVIDER == "smtp":
    if not EMAIL_HOST:
        raise ImproperlyConfigured("EMAIL_PROVIDER=smtp needs EMAIL_HOST.")
    EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
    EMAIL_PORT = env_int("EMAIL_PORT", 587)
    EMAIL_HOST_USER = env("EMAIL_HOST_USER", "")
    EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD", "")
    EMAIL_USE_TLS = env_bool("EMAIL_USE_TLS", True)
    EMAIL_USE_SSL = env_bool("EMAIL_USE_SSL", False)
else:
    EMAIL_BACKEND = env("EMAIL_BACKEND", "django.core.mail.backends.console.EmailBackend")
# Region of the verified SES identity, e.g. ap-south-1. Empty = the instance's default region.
AWS_SES_REGION = env("AWS_SES_REGION", "")
# SES configuration set that publishes delivery/bounce/complaint events to SNS.
SES_CONFIGURATION_SET = env("SES_CONFIGURATION_SET", "")
# ARN of that SNS topic. The webhook /api/v1/webhooks/ses/ stays disabled (404) until it is set.
SES_SNS_TOPIC_ARN = env("SES_SNS_TOPIC_ARN", "")

# Most messages the application may hand to the provider in any 24 hours (0 = no limit). Protects
# the mailbox: Gmail suspends sending for up to a day when its own limit is exceeded.
EMAIL_DAILY_LIMIT = env_int("EMAIL_DAILY_LIMIT", GMAIL_DEFAULT_DAILY_LIMIT if EMAIL_PROVIDER == "gmail" else 0)
SERVER_EMAIL = env("SERVER_EMAIL", DEFAULT_FROM_EMAIL)
# Where replies go (a monitored mailbox). Empty = the contact email from Site settings.
EMAIL_REPLY_TO = env("EMAIL_REPLY_TO", "")
NOTIFY_EMAILS = env_list("NOTIFY_EMAILS", "")
# Largest total attachment size the application will email (proposal PDFs). Larger files are
# shared by secure link only.
EMAIL_MAX_ATTACHMENT_BYTES = env_int("EMAIL_MAX_ATTACHMENT_BYTES", 7 * 1024 * 1024)
if IS_PRODUCTION and EMAIL_PROVIDER in {"gmail", "ses", "smtp"} and re.search(r"@(localhost|example\.(com|org|net))\b", DEFAULT_FROM_EMAIL):
    raise ImproperlyConfigured("Set DEFAULT_FROM_EMAIL to an address on your verified sending domain.")

# Staff and client password-reset links (Django's token generator). Default 2 hours.
PASSWORD_RESET_TIMEOUT = env_int("PASSWORD_RESET_TIMEOUT", 60 * 60 * 2)

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------
LOG_DIR = Path(env("LOG_DIR", str(BASE_DIR / "logs")))
LOG_LEVEL = env("LOG_LEVEL", "INFO")
LOG_TO_FILE = env_bool("LOG_TO_FILE", IS_PRODUCTION)
if LOG_TO_FILE:
    LOG_DIR.mkdir(parents=True, exist_ok=True)

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "filters": {"request_id": {"()": "apps.mailer.context.RequestIdFilter"}},
    "formatters": {
        "standard": {"format": "%(asctime)s %(levelname)s [%(request_id)s] %(name)s %(message)s"},
    },
    "handlers": {
        "console": {"class": "logging.StreamHandler", "formatter": "standard", "filters": ["request_id"]},
        **(
            {
                "file": {
                    "class": "logging.handlers.RotatingFileHandler",
                    "filename": str(LOG_DIR / "tavqen.log"),
                    "maxBytes": 10 * 1024 * 1024,
                    "backupCount": 5,
                    "formatter": "standard",
                    "filters": ["request_id"],
                }
            }
            if LOG_TO_FILE
            else {}
        ),
    },
    "root": {"handlers": ["console", *(["file"] if LOG_TO_FILE else [])], "level": LOG_LEVEL},
    "loggers": {
        "django.request": {"level": "WARNING", "propagate": True},
        "django.security": {"level": "WARNING", "propagate": True},
    },
}
