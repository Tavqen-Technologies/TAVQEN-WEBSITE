"""Proposal routes.

  /api/v1/admin/proposals/...    staff (ADMIN / SUPER_ADMIN), mounted before the generic admin router
  /api/v1/proposal-access/...    public, token-based client access
"""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views_public, views_staff

router = DefaultRouter(trailing_slash=True)
router.include_root_view = False
router.register("proposals", views_staff.ProposalViewSet, basename="proposals")
router.register("templates", views_staff.TemplateViewSet, basename="proposal-templates")
router.register("taxes", views_staff.TaxRateViewSet, basename="proposal-taxes")

staff_urlpatterns = [
    path("overview/", views_staff.OverviewView.as_view(), name="proposals-overview"),
    path("options/", views_staff.OptionsView.as_view(), name="proposals-options"),
    path("settings/", views_staff.SettingsView.as_view(), name="proposals-settings"),
    path("", include(router.urls)),
]

TOKEN = "<str:token>"
public_urlpatterns = [
    path(f"{TOKEN}/", views_public.ProposalAccessView.as_view(), name="proposal-access"),
    path(f"{TOKEN}/pdf/", views_public.ProposalPdfView.as_view(), name="proposal-access-pdf"),
    path(f"{TOKEN}/respond/", views_public.ProposalRespondView.as_view(), name="proposal-access-respond"),
    path(f"{TOKEN}/comments/", views_public.ProposalCommentView.as_view(), name="proposal-access-comments"),
]
