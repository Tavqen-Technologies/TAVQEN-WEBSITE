"""Server-side redirects: validation (loops, chains, unsafe destinations) and
the middleware that applies them to the public site."""

from __future__ import annotations

from urllib.parse import urlsplit

from django.core.cache import cache
from django.db.models import F
from django.http import HttpResponse, HttpResponseGone, HttpResponsePermanentRedirect, HttpResponseRedirect
from django.utils import timezone

from apps.cms.models import SEOSettings

from .models import RedirectRule

CACHE_KEY = "seo:redirect-rules:v1"
RESERVED_PREFIXES = ("/api/", "/api", "/admin", "/django-admin", "/static/", "/media/", "/assets/", "/client")
RESERVED_PATHS = {"/robots.txt", "/sitemap.xml", "/favicon.svg"}
MAX_HOPS = 15


def normalize(path: str) -> str:
    return SEOSettings.normalize_path(path)


def is_internal(destination: str) -> bool:
    return destination.startswith("/") and not destination.startswith("//")


def destination_path(destination: str) -> str | None:
    if not is_internal(destination):
        return None
    return normalize(destination)


def _rules_map(exclude_id: int | None = None) -> dict[str, tuple[str, int]]:
    qs = RedirectRule.objects.filter(is_active=True)
    if exclude_id:
        qs = qs.exclude(pk=exclude_id)
    return {r.source_path: (r.destination, r.redirect_type) for r in qs}


def validate_redirect(source: str, destination: str, redirect_type: int, *, instance_id: int | None,
                      allowed_hosts: list[str], base: str, public_paths: dict[str, str]) -> dict:
    """Returns {"errors": {field: msg}, "warnings": [...], "source", "destination", "final"}."""
    errors: dict[str, str] = {}
    warnings: list[str] = []
    raw_source = (source or "").strip()
    destination = (destination or "").strip()

    if not raw_source.startswith("/") or raw_source.startswith("//") or "://" in raw_source or any(c.isspace() for c in raw_source):
        errors["source_path"] = "Enter a path on this site starting with /, for example /old-page."
    source = normalize(raw_source) if raw_source else ""
    if source and (source in RESERVED_PATHS or any(source == p.rstrip("/") or source.startswith(p) for p in RESERVED_PREFIXES)):
        errors["source_path"] = "This path is reserved for the CMS, API or system files and cannot be redirected."
    if source == "/":
        errors["source_path"] = "The home page cannot be redirected."

    final = None
    if redirect_type == RedirectRule.Type.GONE:
        if destination:
            errors["destination"] = "A 410 response has no destination - leave it empty."
    elif not destination:
        errors["destination"] = "Enter where visitors should be sent."
    elif is_internal(destination):
        if any(c.isspace() for c in destination):
            errors["destination"] = "The destination cannot contain spaces."
    else:
        parts = urlsplit(destination)
        own_host = urlsplit(base).netloc.lower()
        hosts = {h.lower().strip() for h in allowed_hosts or [] if h} | ({own_host} if own_host else set())
        if parts.scheme != "https":
            errors["destination"] = "External destinations must use https://."
        elif parts.username or parts.password or not parts.netloc:
            errors["destination"] = "Enter a valid https:// address."
        elif parts.hostname and parts.hostname.lower() not in hosts and parts.netloc.lower() not in hosts:
            errors["destination"] = (
                f"Redirects to {parts.hostname} are not allowed. Add the host to “Allowed redirect hosts” in SEO settings first."
            )
        elif parts.netloc.lower() == own_host:
            destination = parts.path or "/"
            if parts.query:
                destination += f"?{parts.query}"

    if errors:
        return {"errors": errors, "warnings": warnings, "source": source, "destination": destination, "final": None}

    rules = _rules_map(exclude_id=instance_id)
    dest_path = destination_path(destination) if destination else None
    if dest_path is not None and dest_path == source:
        errors["destination"] = "A page cannot redirect to itself."
        return {"errors": errors, "warnings": warnings, "source": source, "destination": destination, "final": None}

    # Follow the chain from the destination.
    hops, seen, current = [], {source}, dest_path
    while current is not None and current in rules:
        if current in seen:
            errors["destination"] = "This would create a redirect loop: " + " → ".join([source, *hops, current]) + "."
            break
        seen.add(current)
        hops.append(current)
        nxt, rtype = rules[current]
        if rtype == RedirectRule.Type.GONE:
            warnings.append(f"The destination {current} returns 410 Gone. Visitors would end on a removed page.")
            current = None
            break
        current = destination_path(nxt)
        final = nxt
        if len(hops) > MAX_HOPS:
            errors["destination"] = "The redirect chain is too long."
            break
    if errors:
        return {"errors": errors, "warnings": warnings, "source": source, "destination": destination, "final": None}
    if hops:
        warnings.append(
            f"Redirect chain: {source} → {' → '.join(hops)} → {final}. Point directly to {final} to avoid the extra hop."
        )
    inbound = [s for s, (d, t) in rules.items() if t != RedirectRule.Type.GONE and destination_path(d) == source]
    if inbound:
        warnings.append(
            f"{', '.join(inbound[:5])} already redirect{'s' if len(inbound) == 1 else ''} to {source}. "
            "Saving creates a chain; use “Flatten chains” afterwards to point them at the final destination."
        )
    if source in public_paths:
        warnings.append(
            f"{source} currently shows live content (“{public_paths[source]}”). The redirect will replace it for every visitor."
        )
    if dest_path is not None and (final is None) and dest_path not in public_paths and dest_path not in rules:
        warnings.append(f"{dest_path} does not match a published page on this site. Check the destination.")
    return {"errors": {}, "warnings": warnings, "source": source, "destination": destination, "final": final or destination}


def invalidate_cache(*_args, **_kwargs) -> None:
    cache.delete(CACHE_KEY)


def _cached_rules() -> dict[str, tuple[int, str, int]]:
    rules = cache.get(CACHE_KEY)
    if rules is None:
        rules = {r.source_path: (r.pk, r.destination, r.redirect_type) for r in RedirectRule.objects.filter(is_active=True)}
        cache.set(CACHE_KEY, rules, 60)
    return rules


class RedirectMiddleware:
    """Applies CMS redirects before the SPA or API is reached."""

    SKIP = ("/api/", "/static/", "/media/", "/admin", "/django-admin", "/assets/", "/client/")

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.method in {"GET", "HEAD"} and not request.path.startswith(self.SKIP):
            try:
                rule = _cached_rules().get(normalize(request.path))
            except Exception:  # database not ready (e.g. during migrations)
                rule = None
            if rule is not None:
                return self._respond(request, *rule)
        return self.get_response(request)

    def _respond(self, request, pk: int, destination: str, redirect_type: int):
        try:
            RedirectRule.objects.filter(pk=pk).update(hit_count=F("hit_count") + 1, last_hit_at=timezone.now())
        except Exception:
            pass
        if redirect_type == RedirectRule.Type.GONE:
            try:
                from config.seo_views import render_index

                response = HttpResponse(render_index(request.path, status_override=410), status=410, content_type="text/html; charset=utf-8")
            except Exception:
                response = HttpResponseGone("This page has been removed.", content_type="text/plain")
            response["X-Robots-Tag"] = "noindex"
            return response
        target = destination
        query = request.META.get("QUERY_STRING", "")
        if query and is_internal(destination) and "?" not in destination:
            target = f"{destination}?{query}"
        cls = HttpResponsePermanentRedirect if redirect_type == RedirectRule.Type.PERMANENT else HttpResponseRedirect
        return cls(target)
