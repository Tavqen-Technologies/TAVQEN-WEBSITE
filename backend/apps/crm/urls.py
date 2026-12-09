"""/api/v1/admin/crm/ routes (mounted before the generic admin router)."""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter(trailing_slash=True)
router.include_root_view = False
router.register("leads", views.LeadViewSet, basename="crm-leads")
router.register("follow-ups", views.FollowUpViewSet, basename="crm-follow-ups")

urlpatterns = [
    path("overview/", views.OverviewView.as_view(), name="crm-overview"),
    path("options/", views.OptionsView.as_view(), name="crm-options"),
    path("", include(router.urls)),
]
