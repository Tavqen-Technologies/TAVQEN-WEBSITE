from __future__ import annotations

from django.db import connection
from django.db.models import Prefetch
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.models import AuditLog
from apps.audit.services import record
from apps.careers.models import JobApplication, JobOpening
from apps.core.models import PublicationStatus
from apps.core.access import ResourcePermission, can_view, has_perm
from apps.core.permissions import IsCmsUser, is_cms_user
from apps.core.viewsets import CmsModelViewSet, PublicReadOnlyViewSet
from apps.inquiries.models import ProjectInquiry
from apps.media_library.models import MediaAsset
from apps.media_library.serializers import MediaPublicSerializer
from apps.products.models import Product
from apps.products.serializers import ProductListSerializer
from apps.projects.models import Project
from apps.projects.serializers import ProjectListSerializer
from apps.services.models import Service
from apps.services.serializers import ServicePublicSerializer
from apps.team.models import TeamMember

from django.db import transaction
from rest_framework import status as http_status
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError

from .models import FAQ, ImageSlot, InterfaceText, LegalPage, NavigationItem, PageContent, PageSection, SectionProduct, SEOSettings, SiteSettings
from .serializers import (
    ImageSlotSerializer,
    InterfaceTextSerializer,
    image_slot_map,
    interface_text_map,
    AuditLogSerializer,
    FAQAdminSerializer,
    FAQPublicSerializer,
    LegalAdminSerializer,
    LegalPublicSerializer,
    NavigationItemSerializer,
    PageContentAdminSerializer,
    PageContentPublicSerializer,
    PageSectionAdminSerializer,
    SEOSettingsSerializer,
    SiteSettingsSerializer,
)

# --------------------------------------------------------------------------
# Public
# --------------------------------------------------------------------------


@extend_schema(responses=SiteSettingsSerializer)
@api_view(["GET"])
@permission_classes([AllowAny])
def site_settings(request):
    return Response(SiteSettingsSerializer(SiteSettings.load(), context={"request": request}).data)


@extend_schema(responses=NavigationItemSerializer(many=True))
@api_view(["GET"])
@permission_classes([AllowAny])
def navigation(request):
    items = NavigationItem.objects.filter(is_active=True)
    data = NavigationItemSerializer(items, many=True).data
    grouped: dict[str, list] = {"header": [], "footer": [], "legal": []}
    for item in data:
        grouped.setdefault(item["location"], []).append(item)
    return Response(grouped)


def _page_queryset():
    return PageContent.objects.prefetch_related(
        Prefetch("sections", queryset=PageSection.objects.select_related("image", "mobile_image").prefetch_related("media_items__media").order_by("display_order", "id"))
    ).select_related("og_image")


HOME_FEATURED_PRODUCT_LIMIT = 6


def _home_featured_products(page: PageContent) -> list[Product]:
    """
    Products for the home page, in the order chosen in Home → featured_products.

    Only *published* products are returned: choosing a product features it but
    never publishes it, and a product that is later unpublished or archived
    disappears from the home page on its own. If the section does not exist
    (older databases), fall back to the products flagged as featured.
    """
    base = Product.objects.published().select_related("category", "logo", "cover").prefetch_related("screenshots__media")
    section = next((s for s in page.sections.all() if s.key == "featured_products"), None)
    if section is None:
        return list(base.filter(is_featured=True)[:HOME_FEATURED_PRODUCT_LIMIT])
    links = SectionProduct.objects.filter(section=section, product__in=base).order_by("position", "id")
    order = [link.product_id for link in links[:HOME_FEATURED_PRODUCT_LIMIT]]
    by_id = base.in_bulk(order)
    return [by_id[i] for i in order if i in by_id]


@extend_schema(responses=PageContentPublicSerializer)
@api_view(["GET"])
@permission_classes([AllowAny])
def page_detail(request, key: str):
    qs = _page_queryset()
    preview = request.query_params.get("preview") in {"1", "true"} and is_cms_user(request.user)
    if not preview:
        qs = qs.filter(status=PublicationStatus.PUBLISHED)
    page = get_object_or_404(qs, key=key)
    data = PageContentPublicSerializer(page, context={"request": request}).data
    if key == "home":
        ctx = {"request": request}
        data["featured_products"] = ProductListSerializer(_home_featured_products(page), many=True, context=ctx).data
        data["featured_projects"] = ProjectListSerializer(
            Project.objects.published().filter(is_featured=True).select_related("category", "cover")[:4],
            many=True, context=ctx,
        ).data
        data["services"] = ServicePublicSerializer(
            Service.objects.published().select_related("image").prefetch_related("related_projects", "related_services"),
            many=True, context=ctx,
        ).data
    return Response(data)


class PublicFAQViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    queryset = FAQ.objects.published()
    serializer_class = FAQPublicSerializer
    pagination_class = None
    filterset_fields = ["category"]


class PublicLegalViewSet(PublicReadOnlyViewSet):
    queryset = LegalPage.objects.all()
    serializer_class = LegalPublicSerializer
    pagination_class = None


@extend_schema(responses=SEOSettingsSerializer)
@api_view(["GET"])
@permission_classes([AllowAny])
def seo_lookup(request):
    path = "/" + request.query_params.get("path", "/").strip().lstrip("/")
    path = path.rstrip("/") or "/"
    override = SEOSettings.objects.filter(path=path).first()
    # Only the published snapshot is public; drafts, notes and keywords never are.
    if not override or not override.live:
        return Response({})
    live = override.live
    og = MediaAsset.objects.filter(pk=live.get("og_image_id")).first() if live.get("og_image_id") else None
    return Response({
        "id": override.pk, "path": override.path, "title": live.get("title", ""), "description": live.get("description", ""),
        "canonical_url": live.get("canonical_url", ""), "noindex": bool(live.get("noindex")),
        "og_image": MediaPublicSerializer(og, context={"request": request}).data if og else None,
        "created_at": override.created_at, "updated_at": override.updated_at,
    })


@extend_schema(responses=inline_serializer("Health", {"status": serializers.CharField(), "database": serializers.CharField()}))
@api_view(["GET"])
@permission_classes([AllowAny])
@throttle_classes([])
def health(request):
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        db = "ok"
    except Exception:  # pragma: no cover
        db = "error"
    status_code = 200 if db == "ok" else 503
    return Response({"status": "ok" if db == "ok" else "degraded", "database": db}, status=status_code)


# --------------------------------------------------------------------------
# Admin
# --------------------------------------------------------------------------


class SiteSettingsAdminView(APIView):
    permission_classes = [ResourcePermission]
    permission_resource = "site_settings"
    permission_actions = {"PATCH": "manage_settings", "PUT": "manage_settings"}
    serializer_class = SiteSettingsSerializer

    def get(self, request):
        return Response(SiteSettingsSerializer(SiteSettings.load(), context={"request": request}).data)

    def patch(self, request):
        obj = SiteSettings.load()
        serializer = SiteSettingsSerializer(obj, data=request.data, partial=True, context={"request": request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        record(request, AuditLog.Action.UPDATE, "settings", obj, {k: "updated" for k in serializer.validated_data})
        return Response(serializer.data)

    put = patch


class NavigationAdminViewSet(CmsModelViewSet):
    permission_resource = "navigation"
    queryset = NavigationItem.objects.all()
    serializer_class = NavigationItemSerializer
    filterset_fields = ["location", "is_active"]
    search_fields = ["label", "url"]
    resource_name = "navigation"
    has_publication = False


class PageAdminViewSet(CmsModelViewSet):
    permission_resource = "pages"
    queryset = PageContent.objects.select_related("og_image").prefetch_related("sections")
    serializer_class = PageContentAdminSerializer
    filterset_fields = ["status", "key"]
    search_fields = ["title", "hero_title"]
    resource_name = "pages"
    # Page records are fixed (one per public route): creating or deleting one needs
    # pages.create / pages.delete (administrators by default).


class PageSectionAdminViewSet(CmsModelViewSet):
    permission_resource = "pages"
    queryset = PageSection.objects.select_related("page", "image", "mobile_image").prefetch_related("product_links", "media_items__media")
    serializer_class = PageSectionAdminSerializer
    # Note: "page" is reserved for pagination, so filter by page__key.
    filterset_fields = ["page__key", "is_visible"]
    search_fields = ["key", "title"]
    resource_name = "page-sections"
    has_publication = False
    # Adding a section is an edit of its page; removing one needs pages.delete.
    permission_actions = {**CmsModelViewSet.permission_actions, "create": "edit"}

    def _check_page(self, page):
        if page is not None and page.status != PublicationStatus.DRAFT and not self.can_publish():
            raise PermissionDenied("Editors can only edit sections of draft pages.")

    def _guard_page(self, serializer):
        self._check_page(serializer.validated_data.get("page") or getattr(serializer.instance, "page", None))

    def perform_create(self, serializer):
        self._guard_page(serializer)
        super().perform_create(serializer)

    def perform_update(self, serializer):
        self._guard_page(serializer)
        super().perform_update(serializer)

    def perform_destroy(self, instance):
        self._check_page(instance.page)
        super().perform_destroy(instance)

    @extend_schema(
        request=inline_serializer("SectionReorder", {"page": serializers.IntegerField(), "ids": serializers.ListField(child=serializers.IntegerField())}),
        responses=PageSectionAdminSerializer(many=True),
    )
    @action(detail=False, methods=["post"])
    def reorder(self, request):
        """Set the display order of a page's sections: ``{"page": id, "ids": [section ids in order]}``."""
        page = get_object_or_404(PageContent, pk=request.data.get("page"))
        self._check_page(page)
        ids = request.data.get("ids")
        if not isinstance(ids, list) or not all(isinstance(i, int) for i in ids):
            raise ValidationError({"ids": ["Send the section ids in their new order."]})
        sections = {s.pk: s for s in page.sections.all()}
        if set(ids) != set(sections):
            raise ValidationError({"ids": ["The list must contain every section of this page exactly once."]})
        with transaction.atomic():
            for position, pk in enumerate(ids, 1):
                if sections[pk].display_order != position:
                    PageSection.objects.filter(pk=pk).update(display_order=position)
            record(request, AuditLog.Action.UPDATE, self.get_resource_name(), page, {"section_order": ids})
        qs = self.get_queryset().filter(page=page).order_by("display_order", "id")
        return Response(self.get_serializer(qs, many=True).data)


class InterfaceTextAdminView(APIView):
    """
    Interface wording (button labels, empty states, form labels, messages).

    GET returns the edited wording; PUT ``{"values": {key: text}}`` saves the given keys.
    Blank text deletes the override so the built-in default shows again. The text is
    live immediately, so changing it needs pages.publish (like editing a live page).
    """

    permission_classes = [ResourcePermission]
    permission_resource = "pages"
    permission_actions = {"PUT": "publish", "PATCH": "publish"}

    @extend_schema(responses=InterfaceTextSerializer)
    def get(self, request):
        return Response({"values": interface_text_map()})

    @extend_schema(request=InterfaceTextSerializer, responses=InterfaceTextSerializer)
    def put(self, request):
        serializer = InterfaceTextSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = serializer.validated_data["values"]
        existing = {t.key: t for t in InterfaceText.objects.filter(key__in=list(values))}
        changed: dict[str, str] = {}
        with transaction.atomic():
            for key, text in values.items():
                current = existing.get(key)
                if not text.strip():
                    if current:
                        current.delete()
                        changed[key] = "(default)"
                elif current is None:
                    InterfaceText.objects.create(key=key, value=text)
                    changed[key] = text[:200]
                elif current.value != text:
                    current.value = text
                    current.save(update_fields=["value", "updated_at"])
                    changed[key] = text[:200]
            if changed:
                record(request, AuditLog.Action.UPDATE, "interface-text", None, changed)
        return Response({"values": interface_text_map()}, status=http_status.HTTP_200_OK)

    patch = put


class ImageSlotAdminView(APIView):
    """
    Replacement images for fixed visual locations of the site.

    GET returns ``{"slots": {key: {image, mobile_image}}}``; PUT one slot
    ``{"key", "image", "mobile_image"}`` (media ids). Clearing both restores the
    built-in default. Images are live immediately, so saving needs pages.publish.
    """

    permission_classes = [ResourcePermission]
    permission_resource = "pages"
    permission_actions = {"PUT": "publish", "PATCH": "publish"}

    def get(self, request):
        return Response({"slots": image_slot_map()})

    @extend_schema(request=ImageSlotSerializer)
    def put(self, request):
        serializer = ImageSlotSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        key = data["key"]
        image, mobile = data.get("image"), data.get("mobile_image")
        fit, position = data.get("fit", ""), data.get("position", "")
        with transaction.atomic():
            slot = ImageSlot.objects.filter(key=key).first()
            if image is None and mobile is None and not fit and not position:
                if slot:
                    slot.delete()
                    record(request, AuditLog.Action.UPDATE, "image-slot", None, {key: "(default)"})
            else:
                if slot is None:
                    slot = ImageSlot(key=key)
                slot.image, slot.mobile_image, slot.fit, slot.position = image, mobile, fit, position
                slot.save()
                record(request, AuditLog.Action.UPDATE, "image-slot", None, {
                    key: f"image={getattr(image, 'pk', None)} mobile={getattr(mobile, 'pk', None)} fit={fit or 'default'} position={position or 'default'}",
                })
        return Response({"slots": image_slot_map()})

    patch = put


class FAQAdminViewSet(CmsModelViewSet):
    permission_resource = "faqs"
    queryset = FAQ.objects.all()
    serializer_class = FAQAdminSerializer
    filterset_fields = ["status", "category"]
    search_fields = ["question", "answer"]
    ordering_fields = ["display_order", "created_at", "status"]
    resource_name = "faqs"


class LegalAdminViewSet(CmsModelViewSet):
    permission_resource = "legal"
    queryset = LegalPage.objects.all()
    serializer_class = LegalAdminSerializer
    filterset_fields = ["status"]
    search_fields = ["title", "body"]
    resource_name = "legal"


class SEOAdminViewSet(CmsModelViewSet):
    """Legacy path-override endpoint (kept for API compatibility). Writes are
    admin-only and take effect immediately, as before: they publish the record.
    The SEO workspace (/admin/seo/pages/) adds the review workflow."""

    permission_resource = "seo"
    queryset = SEOSettings.objects.select_related("og_image")
    serializer_class = SEOSettingsSerializer
    search_fields = ["path", "title"]
    resource_name = "seo-page"
    has_publication = False
    # Writes publish immediately, so they need seo.publish (as the SEO workspace does).
    permission_actions = {"create": "publish", "update": "publish", "partial_update": "publish", "destroy": "publish"}

    def _publish_snapshot(self, obj):
        from django.utils import timezone

        obj.live = obj.snapshot()
        obj.workflow_status = SEOSettings.Workflow.PUBLISHED
        obj.published_by = obj.updated_by = self.request.user
        obj.published_at = timezone.now()
        obj.save()

    def perform_create(self, serializer):
        super().perform_create(serializer)
        self._publish_snapshot(serializer.instance)

    def perform_update(self, serializer):
        super().perform_update(serializer)
        self._publish_snapshot(serializer.instance)


class AuditLogViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    queryset = AuditLog.objects.all()
    serializer_class = AuditLogSerializer
    permission_classes = [ResourcePermission]
    permission_resource = "audit_log"
    filterset_fields = ["action", "resource"]
    search_fields = ["actor_email", "object_repr", "resource"]


def _counts(model, publishable=True) -> dict:
    qs = model.objects.all()
    if not publishable:
        return {"total": qs.count()}
    return {
        "total": qs.count(),
        "published": qs.filter(status=PublicationStatus.PUBLISHED).count(),
        "draft": qs.filter(status=PublicationStatus.DRAFT).count(),
    }


class DashboardView(APIView):
    """Real counts from the database - nothing is estimated."""

    permission_classes = [IsCmsUser]

    @extend_schema(responses=inline_serializer("Dashboard", {"counts": serializers.DictField()}))
    def get(self, request):
        user = request.user
        # Each figure is included only for users who may view that resource.
        sources = [
            ("products", "products", Product, True), ("projects", "projects", Project, True),
            ("services", "services", Service, True), ("team", "team", TeamMember, True),
            ("careers", "careers", JobOpening, True), ("faqs", "faqs", FAQ, True),
            ("media", "media", MediaAsset, False),
        ]
        data = {
            "counts": {key: _counts(model, publishable) for key, resource, model, publishable in sources if can_view(user, resource)},
            "recent_activity": [],
            "can_view_submissions": has_perm(user, "inquiries.view"),
        }
        if has_perm(user, "inquiries.view"):
            data["counts"]["inquiries"] = {
                "total": ProjectInquiry.objects.count(),
                "new": ProjectInquiry.objects.filter(status=ProjectInquiry.Status.NEW).count(),
            }
            data["recent_inquiries"] = [
                {"id": i.id, "name": i.name, "type": i.get_inquiry_type_display(), "status": i.status, "created_at": i.created_at}
                for i in ProjectInquiry.objects.order_by("-created_at")[:5]
            ]
        if has_perm(user, "applications.view"):
            data["counts"]["applications"] = {
                "total": JobApplication.objects.count(),
                "new": JobApplication.objects.filter(status=JobApplication.Status.NEW).count(),
            }
        activity = AuditLog.objects.exclude(action__in=[AuditLog.Action.LOGIN, AuditLog.Action.LOGOUT, AuditLog.Action.LOGIN_FAILED])
        if not has_perm(user, "audit_log.view"):
            # The audit log covers confidential areas (clients, sales, staff); others see their own work.
            activity = activity.filter(actor=user)
        data["recent_activity"] = AuditLogSerializer(activity[:10], many=True).data
        return Response(data)
