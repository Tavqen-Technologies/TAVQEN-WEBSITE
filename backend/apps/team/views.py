from apps.core.viewsets import CmsModelViewSet, PublicReadOnlyViewSet

from .models import TeamMember
from .serializers import TeamAdminSerializer, TeamPublicSerializer


class PublicTeamViewSet(PublicReadOnlyViewSet):
    queryset = TeamMember.objects.select_related("photo").order_by("-is_founder", "display_order", "name")
    serializer_class = TeamPublicSerializer
    pagination_class = None


class TeamAdminViewSet(CmsModelViewSet):
    permission_resource = "team"
    queryset = TeamMember.objects.select_related("photo")
    serializer_class = TeamAdminSerializer
    filterset_fields = ["status", "is_founder"]
    search_fields = ["name", "position"]
    ordering_fields = ["display_order", "name", "created_at", "status"]
    resource_name = "team"
