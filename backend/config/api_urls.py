"""/api/v1/ routes."""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.accounts import views as accounts
from apps.careers import views as careers
from apps.client_portal.urls import client_urlpatterns, staff_urlpatterns
from apps.cms import views as cms
from apps.inquiries import views as inquiries
from apps.mailer import views as mailer
from apps.media_library import views as media
from apps.proposals.urls import public_urlpatterns as proposal_public_urlpatterns
from apps.proposals.urls import staff_urlpatterns as proposal_staff_urlpatterns
from apps.products import views as products
from apps.projects import views as projects
from apps.seo import views as seo
from apps.services import views as services
from apps.team import views as team

public = DefaultRouter(trailing_slash=True)
public.include_root_view = False
public.register("services", services.PublicServiceViewSet, basename="service")
public.register("products", products.PublicProductViewSet, basename="product")
public.register("product-categories", products.PublicProductCategoryViewSet, basename="product-category")
public.register("projects", projects.PublicProjectViewSet, basename="project")
public.register("project-categories", projects.PublicProjectCategoryViewSet, basename="project-category")
public.register("team", team.PublicTeamViewSet, basename="team")
public.register("careers", careers.PublicCareerViewSet, basename="career")
public.register("faqs", cms.PublicFAQViewSet, basename="faq")
public.register("legal", cms.PublicLegalViewSet, basename="legal")
public.register("inquiries", inquiries.InquiryCreateView, basename="inquiry")
public.register("applications", careers.ApplicationCreateView, basename="application")

admin = DefaultRouter(trailing_slash=True)
admin.include_root_view = False
admin.register("pages", cms.PageAdminViewSet, basename="admin-page")
admin.register("page-sections", cms.PageSectionAdminViewSet, basename="admin-page-section")
admin.register("services", services.ServiceAdminViewSet, basename="admin-service")
admin.register("products", products.ProductAdminViewSet, basename="admin-product")
admin.register("product-categories", products.ProductCategoryAdminViewSet, basename="admin-product-category")
admin.register("product-updates", products.ProductUpdateAdminViewSet, basename="admin-product-update")
admin.register("projects", projects.ProjectAdminViewSet, basename="admin-project")
admin.register("project-categories", projects.ProjectCategoryAdminViewSet, basename="admin-project-category")
admin.register("case-studies", projects.CaseStudyAdminViewSet, basename="admin-case-study")
admin.register("team", team.TeamAdminViewSet, basename="admin-team")
admin.register("careers", careers.JobOpeningAdminViewSet, basename="admin-career")
admin.register("applications", careers.ApplicationAdminViewSet, basename="admin-application")
admin.register("inquiries", inquiries.InquiryAdminViewSet, basename="admin-inquiry")
admin.register("faqs", cms.FAQAdminViewSet, basename="admin-faq")
admin.register("media", media.MediaAdminViewSet, basename="admin-media")
admin.register("navigation", cms.NavigationAdminViewSet, basename="admin-navigation")
admin.register("legal", cms.LegalAdminViewSet, basename="admin-legal")
admin.register("seo", cms.SEOAdminViewSet, basename="admin-seo")
admin.register("audit-log", cms.AuditLogViewSet, basename="admin-audit")
admin.register("users", accounts.UserAdminViewSet, basename="admin-user")
admin.register("email-log", mailer.EmailLogViewSet, basename="admin-email-log")
admin.register("email-suppressions", mailer.SuppressionViewSet, basename="admin-email-suppression")

urlpatterns = [
    path("health/", cms.health, name="health"),
    path("site-settings/", cms.site_settings, name="site-settings"),
    path("navigation/", cms.navigation, name="navigation"),
    path("pages/<slug:key>/", cms.page_detail, name="page-detail"),
    path("seo/", cms.seo_lookup, name="seo-lookup"),
    path("seo/resolve/", seo.public_resolve, name="seo-resolve"),
    path("auth/csrf/", accounts.CsrfView.as_view(), name="auth-csrf"),
    path("auth/login/", accounts.LoginView.as_view(), name="auth-login"),
    path("auth/logout/", accounts.LogoutView.as_view(), name="auth-logout"),
    path("auth/me/", accounts.MeView.as_view(), name="auth-me"),
    path("auth/password/change/", accounts.PasswordChangeView.as_view(), name="auth-password-change"),
    path("auth/password/reset/", accounts.PasswordResetRequestView.as_view(), name="auth-password-reset"),
    path("auth/password/reset/confirm/", accounts.PasswordResetConfirmView.as_view(), name="auth-password-reset-confirm"),
    # Amazon SNS -> SES delivery events (signature-verified; disabled until SES_SNS_TOPIC_ARN is set).
    path("webhooks/ses/", mailer.ses_events_webhook, name="webhook-ses"),
    path("admin/email-status/", mailer.EmailStatusView.as_view(), name="admin-email-status"),
    path("admin/dashboard/", cms.DashboardView.as_view(), name="admin-dashboard"),
    path("admin/settings/", cms.SiteSettingsAdminView.as_view(), name="admin-settings"),
    path("admin/interface-text/", cms.InterfaceTextAdminView.as_view(), name="admin-interface-text"),
    path("admin/image-slots/", cms.ImageSlotAdminView.as_view(), name="admin-image-slots"),
    # SEO workspace (before the generic admin router so its paths are not read as ids).
    path("admin/seo/", include("apps.seo.urls")),
    # Client Portal: staff Client Management and the client-facing API.
    path("admin/clients/", include(staff_urlpatterns)),
    path("client/", include(client_urlpatterns)),
    # Lead management (CRM) and proposals: staff APIs, plus token-based public proposal access.
    path("admin/crm/", include("apps.crm.urls")),
    path("admin/proposals/", include(proposal_staff_urlpatterns)),
    path("proposal-access/", include(proposal_public_urlpatterns)),
    path("admin/", include(admin.urls)),
    path("", include(public.urls)),
]
