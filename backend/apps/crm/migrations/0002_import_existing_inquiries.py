"""Import existing website inquiries as CRM leads.

Rules (approved for Phase 1, Milestone 1):
  new          -> NEW
  in_progress  -> CONTACTED
  closed       -> NEW + a SYSTEM "manual review" activity (outcome unknown;
                  never assumed won or lost)
  spam         -> skipped (no automatic lead)

* The original ProjectInquiry rows are only read, never modified.
* Existing ``internal_notes`` are copied into a NOTE activity; the originals stay.
* Idempotent: inquiries that already have a lead are skipped, so re-running
  creates nothing new. Lead numbers come from the primary key (unique).
* Reverse is a deliberate no-op: it never deletes business data. Unapplying
  ``crm.0001_initial`` afterwards drops the CRM tables; inquiries are untouched.

Self-contained on purpose (frozen historical models, no app imports) so later
changes to apps.crm.services cannot change what this migration did.
"""

from django.db import migrations

STATUS_MAP = {"new": "NEW", "in_progress": "CONTACTED", "closed": "NEW"}
INQUIRY_STATUS_LABELS = {"new": "New", "in_progress": "In progress", "closed": "Closed"}
INQUIRY_TYPE_LABELS = {"project": "Start a project", "general": "General inquiry", "collaboration": "Business collaboration"}
PROJECT_TYPE_LABELS = {
    "web": "Web application", "mobile": "Mobile application", "software": "Custom software",
    "game": "Game development", "design": "UI/UX design", "backend": "Backend & APIs",
    "cloud": "Cloud & deployment", "product": "Digital product", "other": "Something else",
}
CLOSED_REVIEW_SUMMARY = "Manual review required: inquiry was closed before CRM migration"


def import_inquiries(apps, schema_editor):
    ProjectInquiry = apps.get_model("inquiries", "ProjectInquiry")
    Lead = apps.get_model("crm", "Lead")
    LeadStatusChange = apps.get_model("crm", "LeadStatusChange")
    LeadActivity = apps.get_model("crm", "LeadActivity")
    AuditLog = apps.get_model("audit", "AuditLog")

    linked = set(Lead.objects.exclude(inquiry=None).values_list("inquiry_id", flat=True))
    pending = ProjectInquiry.objects.exclude(status="spam").order_by("created_at", "pk")
    for inq in pending.iterator():
        if inq.pk in linked:
            continue
        ref = f"INQ-{inq.pk:05d}"
        status = STATUS_MAP.get(inq.status, "NEW")
        subject = INQUIRY_TYPE_LABELS.get(inq.inquiry_type, inq.inquiry_type)
        if inq.project_type:
            subject = f"{subject}: {PROJECT_TYPE_LABELS.get(inq.project_type, inq.project_type)}"

        lead = Lead.objects.create(
            inquiry_id=inq.pk,
            contact_name=inq.name,
            email=inq.email,
            phone=inq.phone,
            company_name=inq.company,
            subject=subject[:200],
            service_interest=inq.project_type,
            description=inq.description,
            budget_range=inq.budget_range,
            timeline=inq.timeline,
            source="WEBSITE_CONTACT_FORM",
            status=status,
            priority="NORMAL",
        )
        number = f"LEAD-{lead.pk:05d}"
        Lead.objects.filter(pk=lead.pk).update(lead_number=number, created_at=inq.created_at)

        LeadStatusChange.objects.create(
            lead_id=lead.pk, from_status="", to_status=status,
            reason=f"Imported from website inquiry {ref} during CRM migration "
                   f"(inquiry status: {INQUIRY_STATUS_LABELS.get(inq.status, inq.status)}).",
        )
        if (inq.internal_notes or "").strip():
            LeadActivity.objects.create(
                lead_id=lead.pk, kind="NOTE", summary=f"Internal notes copied from inquiry {ref}",
                body=inq.internal_notes, occurred_at=inq.updated_at,
            )
        if inq.status == "closed":
            LeadActivity.objects.create(
                lead_id=lead.pk, kind="SYSTEM", summary=CLOSED_REVIEW_SUMMARY,
                body=(
                    f"The original inquiry {ref} was marked Closed before the CRM existed. Its outcome "
                    "(won, lost or not pursued) was not recorded, so this lead starts as New. Review it "
                    "and set the correct status."
                ),
            )
        AuditLog.objects.create(
            action="create", resource="crm-lead", object_id=str(lead.pk),
            object_repr=f"{number} {inq.name}"[:200],
            changes={"event": "imported_from_inquiry", "inquiry": ref, "source": "WEBSITE_CONTACT_FORM", "status": status},
        )
        linked.add(inq.pk)


class Migration(migrations.Migration):

    dependencies = [
        ("crm", "0001_initial"),
        ("inquiries", "0001_initial"),
        ("audit", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(import_inquiries, migrations.RunPython.noop),
    ]
