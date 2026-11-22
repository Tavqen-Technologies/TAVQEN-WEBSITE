from django.conf import settings
from django.contrib import admin
from django.urls import include, path, re_path
from django.views.static import serve
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView, SpectacularSwaggerView

from .seo_views import robots_txt, sitemap_xml, spa_index

admin.site.site_header = "Tavqen Technology - System administration"
admin.site.site_title = "Tavqen system admin"

urlpatterns = [
    path("api/v1/", include("config.api_urls")),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="api-docs"),
    path("api/redoc/", SpectacularRedocView.as_view(url_name="schema"), name="api-redoc"),
    # Django's built-in admin (super admins only) - the CMS lives at /admin/ in the SPA.
    path("django-admin/", admin.site.urls),
    path("robots.txt", robots_txt, name="robots"),
    path("sitemap.xml", sitemap_xml, name="sitemap"),
]

if settings.DEBUG:
    urlpatterns += [re_path(r"^media/(?P<path>.*)$", serve, {"document_root": settings.MEDIA_ROOT})]

# Everything else renders the React app with server-side SEO metadata.
urlpatterns += [re_path(r"^(?P<path>(?!api/|static/|media/|django-admin/).*)$", spa_index, name="spa")]
