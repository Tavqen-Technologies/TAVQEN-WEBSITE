from __future__ import annotations

from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models


class Role(models.TextChoices):
    SUPER_ADMIN = "SUPER_ADMIN", "Super admin"
    ADMIN = "ADMIN", "Admin"
    EDITOR = "EDITOR", "Editor"
    # Internal team roles (apps.core.access.ROLE_DEFAULTS); never Client Portal roles.
    SEO_TEAM = "SEO_TEAM", "SEO team"
    SALES_TEAM = "SALES_TEAM", "Sales team"
    CONTENT_TEAM = "CONTENT_TEAM", "Content team"
    SUPPORT_TEAM = "SUPPORT_TEAM", "Support team"
    # Client Portal users (apps.client_portal). Never a CMS role: role_of() returns
    # "CLIENT", which is outside STAFF_ROLES, so every staff permission check refuses it.
    CLIENT = "CLIENT", "Client portal user"


class UserManager(BaseUserManager):
    use_in_migrations = True

    def _create_user(self, email, password, **extra):
        if not email:
            raise ValueError("An email address is required.")
        email = self.normalize_email(email).lower()
        user = self.model(email=email, **extra)
        user.set_password(password)
        user.full_clean(exclude=["password"])
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra):
        extra.setdefault("is_staff", False)
        extra.setdefault("is_superuser", False)
        extra.setdefault("role", Role.EDITOR)
        return self._create_user(email, password, **extra)

    def create_superuser(self, email, password=None, **extra):
        extra.setdefault("is_staff", True)
        extra.setdefault("is_superuser", True)
        extra["role"] = Role.SUPER_ADMIN
        return self._create_user(email, password, **extra)


class User(AbstractUser):
    """CMS user. Authenticates with email; ``role`` drives API permissions."""

    username = None
    email = models.EmailField("email address", unique=True)
    role = models.CharField(max_length=16, choices=Role.choices, default=Role.EDITOR, db_index=True)
    # Individually granted staff permissions ("resource.action") on top of the role's
    # defaults. Validated against apps.core.access.GRANTABLE; always empty for CLIENT accounts.
    extra_permissions = models.JSONField(default=list, blank=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS: list[str] = []

    objects = UserManager()

    class Meta:
        ordering = ["email"]

    def save(self, *args, **kwargs):
        self.email = (self.email or "").lower()
        if self.is_superuser:
            self.role = Role.SUPER_ADMIN
        # Only super admins may use the built-in Django admin.
        self.is_staff = self.role == Role.SUPER_ADMIN
        if self.role == Role.CLIENT:
            self.extra_permissions = []
        super().save(*args, **kwargs)
        self.__dict__.pop("_tavqen_permissions", None)  # apps.core.access cache: changes apply at once

    def __str__(self) -> str:
        return self.email

    @property
    def display_name(self) -> str:
        return self.get_full_name() or self.email
