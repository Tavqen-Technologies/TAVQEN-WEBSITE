"""robots.txt: safe default, validation and the text actually served."""

from __future__ import annotations

import re

from .models import RobotsTxtVersion

KNOWN_FIELDS = {"user-agent", "allow", "disallow", "sitemap", "crawl-delay", "host"}
MAX_BYTES = 100_000
RENDER_RESOURCES = ("/assets/", "/static/", "/media/", "/brand/", "/favicon")


def default_robots(base: str) -> str:
    return "\n".join([
        "User-agent: *",
        "Disallow: /admin/",
        "Disallow: /api/",
        "Disallow: /django-admin/",
        "Disallow: /client/",
        "Disallow: /proposal/",
        "",
        f"Sitemap: {base}/sitemap.xml",
    ]) + "\n"


def active_version() -> RobotsTxtVersion | None:
    return RobotsTxtVersion.objects.filter(is_active=True).order_by("-created_at").first()


def served_robots(base: str) -> str:
    """What /robots.txt returns: the active version (or the default), always
    with this site's sitemap location."""
    version = active_version()
    text = version.content if version and version.content.strip() else default_robots(base)
    sitemap_line = f"Sitemap: {base}/sitemap.xml"
    if sitemap_line.lower() not in text.lower():
        text = text.rstrip("\n") + f"\n\n{sitemap_line}\n"
    return text if text.endswith("\n") else text + "\n"


def _rule_matches(rule: str, path: str) -> bool:
    """Google's matching: prefix match, '*' wildcard, '$' end anchor."""
    if rule == "":
        return False
    anchored = rule.endswith("$")
    pattern = re.escape(rule.rstrip("$")).replace(r"\*", ".*")
    return re.match(pattern + ("$" if anchored else ""), path) is not None


def validate_robots(text: str, public_paths: list[str]) -> dict:
    errors: list[str] = []
    warnings: list[str] = []
    full_block = False
    if len(text.encode("utf-8")) > MAX_BYTES:
        errors.append("robots.txt is larger than 100 KB.")
    groups: list[dict] = []
    current: dict | None = None
    last_was_agent = False
    for n, raw in enumerate(text.splitlines(), start=1):
        line = raw.split("#", 1)[0].strip()
        if not line:
            continue
        if ":" not in line:
            errors.append(f"Line {n}: expected “Field: value” (for example “Disallow: /private/”).")
            continue
        name, value = (part.strip() for part in line.split(":", 1))
        key = name.lower()
        if key not in KNOWN_FIELDS:
            warnings.append(f"Line {n}: “{name}” is not a standard robots.txt field and will be ignored by Google.")
            continue
        if key == "user-agent":
            if not value:
                errors.append(f"Line {n}: User-agent needs a value (use * for all crawlers).")
            if current is None or not last_was_agent:
                current = {"agents": [], "rules": []}
                groups.append(current)
            current["agents"].append(value.lower())
            last_was_agent = True
            continue
        last_was_agent = False
        if key == "sitemap":
            if not value.startswith(("http://", "https://")):
                errors.append(f"Line {n}: Sitemap must be a full URL.")
            continue
        if key in {"crawl-delay", "host"}:
            warnings.append(f"Line {n}: Google ignores “{name}”.")
            continue
        if current is None:
            errors.append(f"Line {n}: “{name}” must come after a User-agent line.")
            continue
        if value and not value.startswith(("/", "*")):
            errors.append(f"Line {n}: paths must start with / or *.")
            continue
        current["rules"].append((key, value))

    for group in groups:
        agents = group["agents"]
        applies_widely = any(a in {"*", "googlebot", "bingbot"} for a in agents)
        for key, value in group["rules"]:
            if key == "disallow" and value in {"/", "/*", "*"} and applies_widely:
                full_block = True
            if key == "disallow" and value:
                if any(_rule_matches(value, r) or _rule_matches(value, r + "x.css") for r in RENDER_RESOURCES):
                    warnings.append(
                        f"“Disallow: {value}” blocks files needed to render pages (scripts, styles or images). "
                        "Search engines need them to understand the page."
                    )
        if applies_widely:
            blocked = [p for p in public_paths if _blocked(group["rules"], p)]
            if blocked and not full_block:
                shown = ", ".join(blocked[:6]) + (f" and {len(blocked) - 6} more" if len(blocked) > 6 else "")
                warnings.append(f"These public pages would no longer be crawled: {shown}.")
    if full_block:
        warnings.insert(0, "These rules block the WHOLE site for search engines. Saving requires explicit confirmation.")
    return {"errors": errors, "warnings": warnings, "full_block": full_block}


def _blocked(rules: list[tuple[str, str]], path: str) -> bool:
    """Longest matching rule wins; Allow wins ties (Google's behaviour)."""
    best: tuple[int, bool] | None = None
    for key, value in rules:
        if value and _rule_matches(value, path):
            length = len(value)
            allow = key == "allow"
            if best is None or length > best[0] or (length == best[0] and allow):
                best = (length, allow)
    return best is not None and not best[1]
