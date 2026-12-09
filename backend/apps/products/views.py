from __future__ import annotations

from django.db.models import Count, Q
from rest_framework import viewsets

from apps.core.models import PublicationStatus
from apps.core.viewsets import CmsModelViewSet, PublicReadOnlyViewSet

from .models import Product, ProductCategory, ProductUpdate
from .serializers import (
    ProductAdminSerializer,
    ProductCategorySerializer,
    ProductDetailSerializer,
    ProductListSerializer,
    ProductUpdateAdminSerializer,
)


class PublicProductViewSet(PublicReadOnlyViewSet):
    queryset = Product.objects.select_related("category", "logo", "cover").prefetch_related("screenshots__media").order_by("display_order", "name")
    filterset_fields = {"lifecycle": ["exact"], "category__slug": ["exact"], "is_featured": ["exact"]}
    search_fields = ["name", "tagline", "summary", "description"]
    ordering_fields = ["display_order", "name", "published_at"]

    def get_serializer_class(self):
        return ProductDetailSerializer if self.action == "retrieve" else ProductListSerializer


class PublicProductCategoryViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = ProductCategorySerializer
    pagination_class = None
    lookup_field = "slug"

    def get_queryset(self):
        return ProductCategory.objects.annotate(
            product_count=Count("products", filter=Q(products__status=PublicationStatus.PUBLISHED))
        )


class ProductAdminViewSet(CmsModelViewSet):
    permission_resource = "products"
    queryset = Product.objects.select_related("category", "logo", "cover").prefetch_related(
        "related_products", "screenshots__media"
    )
    serializer_class = ProductAdminSerializer
    filterset_fields = ["status", "lifecycle", "category", "is_featured"]
    search_fields = ["name", "tagline", "summary"]
    ordering_fields = ["display_order", "name", "created_at", "updated_at", "status"]
    resource_name = "products"


class ProductCategoryAdminViewSet(CmsModelViewSet):
    permission_resource = "product_categories"
    queryset = ProductCategory.objects.annotate(product_count=Count("products"))
    serializer_class = ProductCategorySerializer
    search_fields = ["name"]
    resource_name = "product-categories"
    has_publication = False


class ProductUpdateAdminViewSet(CmsModelViewSet):
    permission_resource = "products"
    queryset = ProductUpdate.objects.select_related("product")
    serializer_class = ProductUpdateAdminSerializer
    filterset_fields = ["status", "product"]
    search_fields = ["title", "version", "product__name"]
    resource_name = "product-updates"
