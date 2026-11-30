"""Business logic shared by the client and staff APIs."""

from __future__ import annotations

import hashlib
import io
import logging
import re
import secrets
import zipfile
from datetime import timedelta
from pathlib import Path

from django.conf import settings
from django.contrib.auth import password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import EmailMultiAlternatives
from django.db import IntegrityError, transaction
from django.template.loader import render_to_string
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.accounts.models import Role, User
from apps.audit.services import record

from .models import (
    ClientInvitation,
    ClientMembership,
    ClientNotification,
    ClientOrganization,
    ClientProject,
    ClientRole,
)
from .permissions import capabilities, projects_for

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Config helpers
# ---------------------------------------------------------------------------


def portal_url(path: str = "") -> str:
    base = (getattr(settings, "CLIENT_PORTAL_URL", "") or settings.SITE_URL).rstrip("/")
    return f"{base}{path}"


def audit(request, action: str, resource: str, obj=None, changes: dict | None = None, actor=None):
    record(request, action, resource, obj, changes or {}, actor=actor)


def record_failed_login(request, email: str, reason: str = "") -> None:
    record(request, "login_failed", "client-auth", None, {"reason": reason} if reason else {}, email=email)


# ---------------------------------------------------------------------------
# Email
# ---------------------------------------------------------------------------


def send_templated_email(subject: str, template: str, context: dict, to: list[str]) -> bool:
    """Send an email using templates/client_portal/email/<template>.(txt|html).

    Returns True only when the mail server accepted the message. Never raises.
    When SMTP is not configured nothing is sent and False is returned.
    """
    to = [t for t in to if t]
    if not to or not settings.EMAIL_ENABLED:
        return False
    ctx = {"site_name": "Tavqen Technology", "portal_url": portal_url("/client/login"), **context}
    try:
        text = render_to_string(f"client_portal/email/{template}.txt", ctx)
        html = render_to_string(f"client_portal/email/{template}.html", ctx)
        msg = EmailMultiAlternatives(subject, text, settings.DEFAULT_FROM_EMAIL, to)
        msg.attach_alternative(html, "text/html")
        msg.send(fail_silently=False)
        return True
    except Exception:  # network/SMTP failures
        logger.exception("Client portal email failed: %s", subject)
        return False


def notify_staff(subject: str, body: str) -> None:
    from apps.core.utils import notify

    notify(subject, body, list(settings.NOTIFY_EMAILS))


# ---------------------------------------------------------------------------
# Invitations
# ---------------------------------------------------------------------------


def hash_token(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _new_token() -> tuple[str, str]:
    raw = secrets.token_urlsafe(32)  # 256 bits of randomness
    return raw, hash_token(raw)


def invitation_link(raw: str) -> str:
    return portal_url(f"/client/accept-invitation/{raw}")


def expire_stale(org: ClientOrganization | None = None) -> None:
    qs = ClientInvitation.objects.filter(status=ClientInvitation.Status.PENDING, expires_at__lte=timezone.now())
    if org is not None:
        qs = qs.filter(organization=org)
    qs.update(status=ClientInvitation.Status.EXPIRED)


def _deliver(invitation: ClientInvitation, raw: str) -> dict:
    link = invitation_link(raw)
    sent = send_templated_email(
        "You're invited to the Tavqen Technology Client Portal",
        "invitation",
        {
            "organization": invitation.organization.organization_name,
            "email": invitation.email,
            "role": invitation.get_invited_role_display(),
            "link": link,
            "expires_at": invitation.expires_at,
            "expiry_hours": settings.CLIENT_INVITATION_EXPIRY_HOURS,
        },
        [invitation.email],
    )
    invitation.send_count += 1
    invitation.last_sent_at = timezone.now()
    if sent:
        invitation.delivery_status = ClientInvitation.Delivery.EMAILED
    elif not settings.EMAIL_ENABLED:
        invitation.delivery_status = ClientInvitation.Delivery.MANUAL
    else:
        invitation.delivery_status = ClientInvitation.Delivery.FAILED
    invitation.save(update_fields=["send_count", "last_sent_at", "delivery_status"])
    result = {"delivery_status": invitation.delivery_status, "emailed": sent}
    if invitation.delivery_status == ClientInvitation.Delivery.MANUAL:
        # Only when no mail server exists: give the inviter the link to pass on securely.
        result["manual_link"] = link
        if settings.DEBUG:
            logger.warning("Client invitation link (email not configured): %s", link)
    return result


def create_invitation(*, request, organization: ClientOrganization, email: str, role: str, by_client: bool) -> tuple[ClientInvitation, dict]:
    email = (email or "").strip().lower()
    if not organization.is_active:
        raise ValidationError({"organization": "Approve the organization before inviting people."})
    if role not in ClientRole.values:
        raise ValidationError({"invited_role": "Choose a valid role."})
    existing_user = User.objects.filter(email__iexact=email).first()
    if existing_user is not None and existing_user.role != Role.CLIENT:
        raise ValidationError({"email": "This address belongs to a Tavqen staff account. Invite a different address."})
    if existing_user and ClientMembership.objects.filter(
        organization=organization, user=existing_user, status=ClientMembership.Status.ACTIVE
    ).exists():
        raise ValidationError({"email": "This person is already a member of the organization."})
    expire_stale(organization)
    if ClientInvitation.objects.filter(organization=organization, email=email, status=ClientInvitation.Status.PENDING).exists():
        raise ValidationError({"email": "An invitation for this address is already pending. Resend it instead."})
    raw, digest = _new_token()
    try:
        with transaction.atomic():
            inv = ClientInvitation.objects.create(
                organization=organization, email=email, invited_role=role, token_hash=digest,
                invited_by=request.user, invited_by_client=by_client,
                expires_at=timezone.now() + timedelta(hours=settings.CLIENT_INVITATION_EXPIRY_HOURS),
            )
    except IntegrityError as exc:
        raise ValidationError({"email": "An invitation for this address is already pending."}) from exc
    delivery = _deliver(inv, raw)
    audit(request, "create", "client-invitation", inv, {"email": email, "role": role, "organization": organization.pk, "by_client": by_client, "delivery": inv.delivery_status})
    return inv, delivery


def resend_invitation(*, request, invitation: ClientInvitation) -> dict:
    if invitation.status in {ClientInvitation.Status.ACCEPTED, ClientInvitation.Status.REVOKED}:
        raise ValidationError({"status": f"This invitation was {invitation.get_status_display().lower()} and cannot be resent."})
    if not invitation.organization.is_active:
        raise ValidationError({"organization": "The organization is not active."})
    conflict = ClientInvitation.objects.filter(
        organization=invitation.organization, email=invitation.email, status=ClientInvitation.Status.PENDING
    ).exclude(pk=invitation.pk)
    if conflict.exists():
        raise ValidationError({"email": "Another invitation for this address is pending."})
    raw, digest = _new_token()  # the old link stops working immediately
    invitation.token_hash = digest
    invitation.status = ClientInvitation.Status.PENDING
    invitation.expires_at = timezone.now() + timedelta(hours=settings.CLIENT_INVITATION_EXPIRY_HOURS)
    invitation.save(update_fields=["token_hash", "status", "expires_at"])
    delivery = _deliver(invitation, raw)
    audit(request, "update", "client-invitation", invitation, {"event": "resent", "delivery": invitation.delivery_status})
    return delivery


def revoke_invitation(*, request, invitation: ClientInvitation) -> None:
    if invitation.status != ClientInvitation.Status.PENDING:
        raise ValidationError({"status": "Only pending invitations can be revoked."})
    invitation.status = ClientInvitation.Status.REVOKED
    invitation.revoked_at = timezone.now()
    invitation.revoked_by = request.user
    invitation.save(update_fields=["status", "revoked_at", "revoked_by"])
    audit(request, "update", "client-invitation", invitation, {"event": "revoked"})


INVALID_INVITATION = "This invitation link is invalid, has expired or has already been used. Ask Tavqen or your organization owner for a new one."


def find_valid_invitation(raw: str, *, lock: bool = False) -> ClientInvitation:
    if not raw or len(raw) > 200:
        raise ValidationError({"token": INVALID_INVITATION})
    qs = ClientInvitation.objects.select_related("organization")
    if lock:
        qs = qs.select_for_update()
    inv = qs.filter(token_hash=hash_token(raw)).first()
    if inv is None or inv.status != ClientInvitation.Status.PENDING:
        raise ValidationError({"token": INVALID_INVITATION})
    if inv.is_expired:
        ClientInvitation.objects.filter(pk=inv.pk).update(status=ClientInvitation.Status.EXPIRED)
        raise ValidationError({"token": INVALID_INVITATION})
    if not inv.organization.is_active:
        raise ValidationError({"token": "This organization's portal access is not active. Please contact Tavqen."})
    return inv


def accept_invitation(*, request, raw: str, first_name: str, last_name: str, password: str) -> ClientMembership:
    with transaction.atomic():
        inv = find_valid_invitation(raw, lock=True)
        # Claim the invitation with a conditional UPDATE so two simultaneous
        # submissions can never both succeed (SQLite ignores SELECT ... FOR UPDATE).
        claimed = ClientInvitation.objects.filter(pk=inv.pk, status=ClientInvitation.Status.PENDING).update(
            status=ClientInvitation.Status.ACCEPTED
        )
        if claimed != 1:
            raise ValidationError({"token": INVALID_INVITATION})
        user = User.objects.filter(email__iexact=inv.email).first()
        if user is not None and user.role != Role.CLIENT:
            raise ValidationError({"token": "This address belongs to a Tavqen staff account and cannot join the client portal."})
        if user is not None:
            # Existing client account (member of another organization): prove it is theirs.
            if not user.is_active or not user.check_password(password):
                raise ValidationError({"password": "Enter the password of your existing Tavqen client account."})
        else:
            if not first_name.strip():
                raise ValidationError({"first_name": "Enter your first name."})
            candidate = User(email=inv.email, first_name=first_name, last_name=last_name, role=Role.CLIENT)
            try:
                password_validation.validate_password(password, candidate)
            except DjangoValidationError as exc:
                raise ValidationError({"password": exc.messages}) from exc
            user = User.objects.create_user(inv.email, password, role=Role.CLIENT, first_name=first_name[:150], last_name=last_name[:150])
        has_owner = ClientMembership.objects.filter(
            organization=inv.organization, role=ClientRole.OWNER, status=ClientMembership.Status.ACTIVE
        ).exclude(user=user).exists()
        # The first person to join an organization becomes its owner.
        role = inv.invited_role if has_owner else ClientRole.OWNER
        now = timezone.now()
        membership, created = ClientMembership.objects.get_or_create(
            organization=inv.organization, user=user,
            defaults={"role": role, "invited_by": inv.invited_by, "email_verified_at": now, "joined_at": now},
        )
        if not created:
            membership.role, membership.status, membership.email_verified_at = role, ClientMembership.Status.ACTIVE, now
            membership.save(update_fields=["role", "status", "email_verified_at", "updated_at"])
        inv.status = ClientInvitation.Status.ACCEPTED
        inv.accepted_at = now
        inv.accepted_user = user
        inv.save(update_fields=["status", "accepted_at", "accepted_user"])
        audit(request, "update", "client-invitation", inv, {"event": "accepted", "role": role}, actor=user)
        audit(request, "create", "client-membership", membership, {"role": role, "organization": inv.organization_id}, actor=user)
    name = user.get_full_name() or user.email
    notify_members(
        inv.organization, audience(inv.organization, roles={ClientRole.OWNER}, exclude_user=user),
        kind="member_joined", title=f"{name} joined {inv.organization.organization_name}",
        link="/client/organization/members", dedupe=f"member_joined:{membership.pk}:{now:%Y%m%d%H%M}",
    )
    notify_staff("Client invitation accepted", f"{user.email} joined {inv.organization.organization_name} as {membership.get_role_display()}.")
    return membership


# ---------------------------------------------------------------------------
# Notifications
# ---------------------------------------------------------------------------


def audience(org: ClientOrganization, *, project: ClientProject | None = None, capability: str | None = None,
             roles: set[str] | None = None, exclude_user=None) -> list[ClientMembership]:
    """Active members who are allowed to see the thing being announced."""
    if not org.is_active:
        return []
    out = []
    for m in ClientMembership.objects.select_related("user", "organization").filter(
        organization=org, status=ClientMembership.Status.ACTIVE, user__is_active=True
    ):
        if exclude_user is not None and m.user_id == exclude_user.pk:
            continue
        if roles and m.role not in roles:
            continue
        if capability and capability not in capabilities(m):
            continue
        if project is not None and not projects_for(m).filter(pk=project.pk).exists():
            continue
        out.append(m)
    return out


def notify_members(org, memberships: list[ClientMembership], *, kind: str, title: str, link: str, dedupe: str, body: str = "", email: bool = True) -> int:
    """In-app notification (+ optional email) for each member, at most once per event.
    Titles and bodies must not contain confidential details: the email only says
    something happened and links to the portal."""
    created = 0
    for m in memberships:
        try:
            with transaction.atomic():
                note = ClientNotification.objects.create(
                    user=m.user, organization=org, kind=kind, title=title[:200], body=body[:300], link=link[:300], dedupe_key=dedupe[:120]
                )
        except IntegrityError:
            continue  # already notified for this event
        created += 1
        if email and settings.EMAIL_ENABLED:
            ok = send_templated_email(
                f"{title[:120]} - Tavqen Client Portal", "notification",
                {"title": title, "body": body, "link": portal_url(link), "name": m.user.first_name or "there", "organization": org.organization_name},
                [m.user.email],
            )
            if ok:
                ClientNotification.objects.filter(pk=note.pk).update(emailed=True)
    return created


# ---------------------------------------------------------------------------
# Files
# ---------------------------------------------------------------------------

SIGNATURES = {
    ".pdf": ([b"%PDF"], "application/pdf"),
    ".png": ([b"\x89PNG\r\n\x1a\n"], "image/png"),
    ".jpg": ([b"\xff\xd8\xff"], "image/jpeg"),
    ".jpeg": ([b"\xff\xd8\xff"], "image/jpeg"),
    ".gif": ([b"GIF87a", b"GIF89a"], "image/gif"),
    ".webp": ([b"RIFF"], "image/webp"),
    ".doc": ([b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"], "application/msword"),
    ".xls": ([b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"], "application/vnd.ms-excel"),
    ".ppt": ([b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"], "application/vnd.ms-powerpoint"),
    ".docx": ([b"PK\x03\x04"], "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
    ".xlsx": ([b"PK\x03\x04"], "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
    ".pptx": ([b"PK\x03\x04"], "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
    ".txt": ([], "text/plain"),
    ".csv": ([], "text/csv"),
    ".md": ([], "text/markdown"),
}
ALLOWED_EXTENSIONS = sorted(SIGNATURES)
_BAD_ZIP_MEMBER = re.compile(r"\.(exe|dll|bat|cmd|com|sh|ps1|js|vbs|jar|msi|scr)$|vbaProject\.bin$", re.I)


def safe_filename(name: str) -> str:
    base = Path((name or "").replace("\\", "/")).name
    base = re.sub(r"[\x00-\x1f\x7f/]", "", base).strip(" .")
    return (base or "file")[:200]


def validate_upload(upload, max_bytes: int) -> tuple[str, str]:
    """Validate an uploaded file by size, extension AND content. Returns (safe_name, content_type)."""
    name = safe_filename(getattr(upload, "name", ""))
    ext = Path(name).suffix.lower()
    if ext not in SIGNATURES:
        raise ValidationError(f"This file type is not allowed. Allowed: {', '.join(e.lstrip('.') for e in ALLOWED_EXTENSIONS)}.")
    if upload.size > max_bytes:
        raise ValidationError(f"Files must be smaller than {max_bytes // (1024 * 1024)} MB.")
    if upload.size == 0:
        raise ValidationError("The file is empty.")
    signatures, content_type = SIGNATURES[ext]
    upload.seek(0)
    head = upload.read(8192)
    upload.seek(0)
    if signatures and not any(head.startswith(sig) for sig in signatures):
        raise ValidationError("The file's content does not match its type.")
    if ext == ".webp" and head[8:12] != b"WEBP":
        raise ValidationError("The file's content does not match its type.")
    if ext in {".docx", ".xlsx", ".pptx"}:
        try:
            data = upload.read()
            upload.seek(0)
            with zipfile.ZipFile(io.BytesIO(data)) as zf:
                names = zf.namelist()
        except zipfile.BadZipFile as exc:
            raise ValidationError("The document appears to be damaged.") from exc
        if "[Content_Types].xml" not in names:
            raise ValidationError("The file's content does not match its type.")
        if any(_BAD_ZIP_MEMBER.search(n) or n.startswith("/") or ".." in n.split("/") for n in names):
            raise ValidationError("Documents with macros or embedded programs are not accepted.")
    if not signatures:  # text formats
        if b"\x00" in head:
            raise ValidationError("The file's content does not match its type.")
        try:
            head[: max(len(head) - 4, 0)].decode("utf-8")
        except UnicodeDecodeError as exc:
            raise ValidationError("Text files must be UTF-8 encoded.") from exc
    return name, content_type


def file_response(field, filename: str, content_type: str):
    from django.http import FileResponse, Http404

    if not field:
        raise Http404
    try:
        handle = field.open("rb")
    except FileNotFoundError as exc:
        raise Http404 from exc
    response = FileResponse(handle, as_attachment=True, filename=filename, content_type=content_type or "application/octet-stream")
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    response["Content-Security-Policy"] = "default-src 'none'; sandbox"
    return response


# ---------------------------------------------------------------------------
# Support ticket workflow
# ---------------------------------------------------------------------------

def _ticket_status():
    from .models import SupportTicket

    return SupportTicket.Status


def ticket_transitions() -> dict[str, set[str]]:
    S = _ticket_status()
    active = {S.OPEN, S.IN_PROGRESS, S.WAITING_FOR_CLIENT, S.WAITING_FOR_TAVQEN}
    allowed = {s: (active | {S.RESOLVED, S.CLOSED}) - {s, S.OPEN} for s in active}
    allowed[S.RESOLVED] = {S.OPEN, S.IN_PROGRESS, S.WAITING_FOR_CLIENT, S.WAITING_FOR_TAVQEN, S.CLOSED}
    allowed[S.CLOSED] = {S.OPEN, S.IN_PROGRESS}  # explicit reopen by staff
    return allowed


def check_ticket_transition(old: str, new: str) -> None:
    """Staff status changes. Same status is a no-op; anything else must be an allowed step."""
    S = _ticket_status()
    if new not in S.values:
        raise ValidationError({"status": "Unknown status."})
    if old != new and new not in ticket_transitions().get(old, set()):
        raise ValidationError({"status": f"A ticket that is {S(old).label.lower()} cannot be moved to {S(new).label.lower()}."})


def apply_ticket_status(ticket, new: str) -> None:
    """Set status and keep closed_at consistent (caller saves)."""
    S = _ticket_status()
    ticket.status = new
    if new in {S.RESOLVED, S.CLOSED}:
        ticket.closed_at = ticket.closed_at or timezone.now()
    else:
        ticket.closed_at = None


def client_can_reopen(ticket) -> bool:
    S = _ticket_status()
    if ticket.status not in {S.RESOLVED, S.CLOSED}:
        return False
    if ticket.closed_at is None:
        return True
    return timezone.now() - ticket.closed_at <= timedelta(days=settings.CLIENT_TICKET_REOPEN_DAYS)


# ---------------------------------------------------------------------------
# Approvals
# ---------------------------------------------------------------------------

def record_approval_response(*, request, approval, decision: str, comment: str):
    """Record a client decision exactly once per round. Returns the response row.

    The conditional UPDATE guarantees one decision per round even with
    simultaneous submissions; the response row keeps the full history (and the
    document version the client looked at) when later rounds follow.
    """
    from .models import ClientApproval, ClientApprovalResponse

    new_status = ClientApproval.Status.APPROVED if decision == "approve" else ClientApproval.Status.REJECTED
    now = timezone.now()
    with transaction.atomic():
        updated = ClientApproval.objects.filter(pk=approval.pk, status=ClientApproval.Status.PENDING, round=approval.round).update(
            status=new_status, responded_by=request.user, responded_at=now, response_comment=comment
        )
        if updated != 1:
            raise ValidationError({"decision": "This request has already been answered or was withdrawn."})
        approval.refresh_from_db()
        response = ClientApprovalResponse.objects.create(
            approval=approval, round=approval.round, decision=new_status, comment=comment, responded_by=request.user,
            document=approval.document, document_version=approval.document.version_number if approval.document_id else None,
        )
    audit(request, "update", "client-approval", approval, {"decision": new_status, "round": approval.round, "comment": bool(comment),
                                                          "document_version": response.document_version})
    return response


def resubmit_approval(*, request, approval, message: str = "", document=None):
    """Staff re-open a request after changes were requested: a new round starts.
    Earlier responses stay in ClientApprovalResponse untouched."""
    from .models import ClientApproval

    if approval.status != ClientApproval.Status.REJECTED:
        raise ValidationError({"status": "Only requests where changes were requested can be resubmitted."})
    if document is not None:
        if document.organization_id != approval.organization_id:
            raise ValidationError({"document": "That document belongs to a different organization."})
        if document.visibility == document.Visibility.STAFF or not document.is_current:
            raise ValidationError({"document": "Choose a current document that is shared with the client."})
    with transaction.atomic():
        updated = ClientApproval.objects.filter(pk=approval.pk, status=ClientApproval.Status.REJECTED).update(
            status=ClientApproval.Status.PENDING, round=approval.round + 1, responded_by=None, responded_at=None, response_comment="",
            document=document or approval.document, description=(f"{approval.description}\n\nRevision {approval.round + 1}: {message}".strip() if message else approval.description),
        )
        if updated != 1:
            raise ValidationError({"status": "This request changed in the meantime. Reload and try again."})
        approval.refresh_from_db()
    audit(request, "update", "client-approval", approval, {"event": "resubmitted", "round": approval.round, "document": approval.document_id})
    return approval
