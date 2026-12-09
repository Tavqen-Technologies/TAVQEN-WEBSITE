"""Client Portal routes.

  /api/v1/client/...         client-facing (role CLIENT + active membership)
  /api/v1/admin/clients/...  staff Client Management (administrators)
"""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views_auth, views_client, views_staff

client_router = DefaultRouter(trailing_slash=True)
client_router.include_root_view = False
client_router.register("organization/members", views_client.MemberViewSet, basename="client-members")
client_router.register("organization/invitations", views_client.OrgInvitationViewSet, basename="client-org-invitations")
client_router.register("projects", views_client.ProjectViewSet, basename="client-projects")
client_router.register("support", views_client.TicketViewSet, basename="client-support")
client_router.register("documents", views_client.DocumentViewSet, basename="client-documents")
client_router.register("approvals", views_client.ApprovalViewSet, basename="client-approvals")
client_router.register("invoices", views_client.InvoiceViewSet, basename="client-invoices")
client_router.register("notifications", views_client.NotificationViewSet, basename="client-notifications")

client_urlpatterns = [
    path("auth/login/", views_auth.ClientLoginView.as_view(), name="client-login"),
    path("auth/logout/", views_auth.ClientLogoutView.as_view(), name="client-logout"),
    path("auth/me/", views_auth.ClientMeView.as_view(), name="client-me"),
    path("auth/switch-organization/", views_auth.SwitchOrganizationView.as_view(), name="client-switch-org"),
    path("auth/account/", views_auth.ClientAccountView.as_view(), name="client-account"),
    path("auth/password/change/", views_auth.ClientPasswordChangeView.as_view(), name="client-password-change"),
    path("auth/password/reset/", views_auth.ClientPasswordResetRequestView.as_view(), name="client-password-reset"),
    path("auth/password/reset/confirm/", views_auth.ClientPasswordResetConfirmView.as_view(), name="client-password-reset-confirm"),
    path("invitations/verify/", views_auth.InvitationVerifyView.as_view(), name="client-invitation-verify"),
    path("invitations/accept/", views_auth.InvitationAcceptView.as_view(), name="client-invitation-accept"),
    path("dashboard/", views_client.DashboardView.as_view(), name="client-dashboard"),
    path("activity/", views_client.ActivityView.as_view(), name="client-activity"),
    path("organization/", views_client.OrganizationView.as_view(), name="client-organization"),
    path("organization/change-request/", views_client.OrganizationChangeRequestView.as_view(), name="client-org-change"),
    path("support/attachments/<int:pk>/download/", views_client.AttachmentDownloadView.as_view(), name="client-attachment-download"),
    path("", include(client_router.urls)),
]

staff_router = DefaultRouter(trailing_slash=True)
staff_router.include_root_view = False
staff_router.register("organizations", views_staff.OrganizationAdminViewSet, basename="clients-organizations")
staff_router.register("memberships", views_staff.MembershipAdminViewSet, basename="clients-memberships")
staff_router.register("invitations", views_staff.InvitationAdminViewSet, basename="clients-invitations")
staff_router.register("projects", views_staff.ProjectAdminViewSet, basename="clients-projects")
staff_router.register("milestones", views_staff.MilestoneAdminViewSet, basename="clients-milestones")
staff_router.register("updates", views_staff.UpdateAdminViewSet, basename="clients-updates")
staff_router.register("documents", views_staff.DocumentAdminViewSet, basename="clients-documents")
staff_router.register("support", views_staff.TicketAdminViewSet, basename="clients-support")
staff_router.register("approvals", views_staff.ApprovalAdminViewSet, basename="clients-approvals")
staff_router.register("invoices", views_staff.InvoiceAdminViewSet, basename="clients-invoices")

staff_urlpatterns = [
    path("overview/", views_staff.OverviewView.as_view(), name="clients-overview"),
    path("activity/", views_staff.ActivityView.as_view(), name="clients-activity"),
    path("options/", views_staff.OptionsView.as_view(), name="clients-options"),
    path("support/attachments/<int:pk>/download/", views_staff.StaffAttachmentDownloadView.as_view(), name="clients-attachment-download"),
    path("", include(staff_router.urls)),
]
