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
from apps.core.permissions import AdminWriteEditorRead, IsAdminRole, IsCmsUser, can_publish, is_cms_user
from apps.core.viewsets import CmsModelViewSet, PublicReadOnlyViewSet
from apps.inquiries.models import ProjectInquiry
from apps.media_library.models import MediaAsset
from apps.products.models import Product
from apps.products.serializers import ProductListSerializer
from apps.projects.models import Project
from apps.projects.serializers import ProjectListSerializer
from apps.services.models import Service
from apps.services.serializers import ServicePublicSerializer
from apps.team.models import TeamMember

from .models import FAQ, LegalPage, NavigationItem, PageContent, PageSection, SectionProduct, SEOSettings, SiteSettings
from .serializers import (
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
        Prefetch("sections", queryset=PageSection.objects.select_related("image").order_by("display_order", "id"))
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
    base = Product.objects.published().select_related("category", "logo", "cover")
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
            Service.objects.published().select_related("image").prefetch_related("related_projects"),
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
    override = SEOSettings.objects.filter(path=path).select_related("og_image").first()
    if not override:
        return Response({})
    return Response(SEOSettingsSerializer(override, context={"request": request}).data)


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
    permission_classes = [AdminWriteEditorRead]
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
    queryset = NavigationItem.objects.all()
    serializer_class = NavigationItemSerializer
    permission_classes = [AdminWriteEditorRead]
    filterset_fields = ["location", "is_active"]
    search_fields = ["label", "url"]
    resource_name = "navigation"
    has_publication = False


class PageAdminViewSet(CmsModelViewSet):
    queryset = PageContent.objects.select_related("og_image").prefetch_related("sections")
    serializer_class = PageContentAdminSerializer
    filterset_fields = ["status", "key"]
    search_fields = ["title", "hero_title"]
    resource_name = "pages"

    def get_permissions(self):
        # Page records are fixed (one per public route): only admins may create/delete them.
        if self.action in {"create", "destroy"}:
            return [IsAdminRole()]
        return super().get_permissions()


class PageSectionAdminViewSet(CmsModelViewSet):
    queryset = PageSection.objects.select_related("page", "image").prefetch_related("product_links")
    serializer_class = PageSectionAdminSerializer
    # Note: "page" is reserved for pagination, so filter by page__key.
    filterset_fields = ["page__key", "is_visible"]
    search_fields = ["key", "title"]
    resource_name = "page-sections"
    has_publication = False

    def _guard_page(self, serializer):
        page = serializer.validated_data.get("page") or getattr(serializer.instance, "page", None)
        if page is not None and page.status != PublicationStatus.DRAFT and not can_publish(self.request.user):
            from rest_framework.exceptions import PermissionDenied

            raise PermissionDenied("Editors can only edit sections of draft pages.")

    def perform_create(self, serializer):
        self._guard_page(serializer)
        super().perform_create(serializer)

    def perform_update(self, serializer):
        self._guard_page(serializer)
        super().perform_update(serializer)


class FAQAdminViewSet(CmsModelViewSet):
    queryset = FAQ.objects.all()
    serializer_class = FAQAdminSerializer
    filterset_fields = ["status", "category"]
    search_fields = ["question", "answer"]
    ordering_fields = ["display_order", "created_at", "status"]
    resource_name = "faqs"


class LegalAdminViewSet(CmsModelViewSet):
    queryset = LegalPage.objects.all()
    serializer_class = LegalAdminSerializer
    permission_classes = [AdminWriteEditorRead]
    filterset_fields = ["status"]
    search_fields = ["title", "body"]
    resource_name = "legal"


class SEOAdminViewSet(CmsModelViewSet):
    queryset = SEOSettings.objects.select_related("og_image")
    serializer_class = SEOSettingsSerializer
    permission_classes = [AdminWriteEditorRead]
    search_fields = ["path", "title"]
    resource_name = "seo"
    has_publication = False


class AuditLogViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    queryset = AuditLog.objects.all()
    serializer_class = AuditLogSerializer
    permission_classes = [IsAdminRole]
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
        data = {
            "counts": {
                "products": _counts(Product),
                "projects": _counts(Project),
                "services": _counts(Service),
                "team": _counts(TeamMember),
                "careers": _counts(JobOpening),
                "faqs": _counts(FAQ),
                "media": _counts(MediaAsset, publishable=False),
            },
            "recent_activity": [],
            "can_view_submissions": can_publish(request.user),
        }
        if can_publish(request.user):
            data["counts"]["inquiries"] = {
                "total": ProjectInquiry.objects.count(),
                "new": ProjectInquiry.objects.filter(status=ProjectInquiry.Status.NEW).count(),
            }
            data["counts"]["applications"] = {
                "total": JobApplication.objects.count(),
                "new": JobApplication.objects.filter(status=JobApplication.Status.NEW).count(),
            }
            data["recent_inquiries"] = [
                {"id": i.id, "name": i.name, "type": i.get_inquiry_type_display(), "status": i.status, "created_at": i.created_at}
                for i in ProjectInquiry.objects.order_by("-created_at")[:5]
            ]
        activity = AuditLog.objects.exclude(action__in=[AuditLog.Action.LOGIN, AuditLog.Action.LOGOUT, AuditLog.Action.LOGIN_FAILED])
        data["recent_activity"] = AuditLogSerializer(activity[:10], many=True).data
        return Response(data)
