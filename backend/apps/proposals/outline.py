"""The proposal's structure: which sections exist and the order they appear in.

One definition is used by the staff preview, the client's web view and the
PDF, so all three always show the same document in the same order.

Two kinds of text section:
* the original fixed fields on ``ProposalVersion`` (``FIELD``), and
* optional sections stored in ``ProposalVersion.sections`` (``EXTRA``), keyed
  by the names below.
A section appears only when it has text, so a proposal carries exactly the
sections that are relevant to it - a small website quote stays short, a large
product build can use the full set.

Entries starting with "@" are structured blocks (tables), not free text.
"""

from __future__ import annotations

FIELD, EXTRA, BLOCK = "field", "extra", "block"

# (key, title, kind, hint for the editor)
OUTLINE: list[tuple[str, str, str, str]] = [
    ("executive_summary", "Executive summary", EXTRA, "The whole proposal in a few sentences: the need, what we propose and the outcome. Keep prices out."),
    ("project_description", "Project overview", FIELD, ""),
    ("client_understanding", "Our understanding of your needs", EXTRA, "The client's business, the problem and why it matters now, in their words."),
    ("objectives", "Project objectives", EXTRA, "Measurable goals the project must achieve. One per line, starting with '- '."),
    ("proposed_solution", "Proposed solution", EXTRA, "What we will build and how it solves the problem."),
    ("scope_of_work", "Scope of work", FIELD, ""),
    ("features", "Features and functionality", EXTRA, "Feature list grouped by module. One per line, starting with '- '."),
    ("@deliverables", "Deliverables", BLOCK, ""),
    ("technical_approach", "Technology and approach", FIELD, ""),
    ("design_approach", "UI/UX and design approach", EXTRA, "Research, wireframes, visual design, review rounds. Leave empty when design is not part of the work."),
    ("@phases", "Milestones and timeline", BLOCK, ""),
    ("timeline_summary", "Timeline", FIELD, ""),
    ("team", "Team and responsibilities", EXTRA, "Roles on our side and who the client's point of contact is."),
    ("@pricing", "Investment", BLOCK, ""),
    ("@schedule", "Payment schedule", BLOCK, ""),
    ("payment_terms", "Payment terms", FIELD, ""),
    ("third_party_costs", "Third-party costs and recurring charges", EXTRA, "Hosting, domains, licences, app-store and API fees: what they are, who pays, what is not included."),
    ("assumptions", "Assumptions", FIELD, ""),
    ("dependencies", "Dependencies", EXTRA, "What the plan depends on: content, access, approvals, third parties."),
    ("client_responsibilities", "Client responsibilities", FIELD, ""),
    ("out_of_scope", "Out of scope", EXTRA, "What is explicitly not included. This protects both sides from misunderstandings."),
    ("change_requests", "Change requests", EXTRA, "How requests outside the agreed scope are estimated, approved in writing and billed."),
    ("quality_assurance", "Testing and quality assurance", EXTRA, "Test types, devices/browsers covered, and the acceptance procedure."),
    ("deployment_handover", "Deployment and handover", EXTRA, "Go-live, source code, credentials, documentation and training."),
    ("support", "Maintenance and support", EXTRA, "What support is included after launch, response times, and what is billed separately."),
    ("warranty", "Warranty and defect correction", EXTRA, "The period in which defects are fixed at no charge, and what counts as a defect. Leave empty if not offered."),
    ("intellectual_property", "Intellectual property and ownership", EXTRA, "Who owns the deliverables and when ownership transfers; pre-existing and third-party components."),
    ("confidentiality", "Confidentiality and data handling", EXTRA, "How confidential information and personal data are handled."),
    ("terms_and_conditions", "Terms and conditions", FIELD, ""),
    ("next_steps", "Acceptance and next steps", EXTRA, "What happens after the client accepts: kickoff, first invoice, first milestone."),
]

EXTRA_SECTIONS: dict[str, tuple[str, str]] = {k: (title, hint) for k, title, kind, hint in OUTLINE if kind == EXTRA}
TITLES: dict[str, str] = {k: title for k, title, _kind, _hint in OUTLINE}


def clean_sections(value) -> dict[str, str]:
    """Keep known keys with non-empty text, in outline order."""
    value = value if isinstance(value, dict) else {}
    return {k: str(value[k]) for k in EXTRA_SECTIONS if str(value.get(k) or "").strip()}


def document_outline(version) -> list[dict]:
    """The blocks of a version in display order; empty sections are left out."""
    extra = clean_sections(version.sections)
    out: list[dict] = []
    for key, title, kind, _hint in OUTLINE:
        if kind == BLOCK:
            name = key[1:]
            if name == "deliverables" and not version.deliverables.exists():
                continue
            if name == "phases" and not version.phases.exists():
                continue
            if name == "schedule" and not version.payment_schedule.exists():
                continue
            out.append({"type": name, "key": name, "title": title})
            continue
        text = getattr(version, key, "") if kind == FIELD else extra.get(key, "")
        if (text or "").strip():
            out.append({"type": "text", "key": key, "title": title, "text": text})
    return out
