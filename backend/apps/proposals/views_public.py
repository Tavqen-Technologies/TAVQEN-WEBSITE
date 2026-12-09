"""Public proposal access (/api/v1/proposal-access/<token>/...).

No session or account: the unguessable token is the credential. Responses are
never cached or indexed, contain only client-facing content (see
serializers.client_document) and are rate limited per IP. Any invalid,
expired, revoked or superseded link gets the same generic 404.
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.client_portal.services import file_response

from . import services
from .serializers import PublicCommentSerializer, RespondSerializer, client_document
from .throttles import ProposalAccessThrottle, ProposalResponseThrottle


def _private(response):
    response["Cache-Control"] = "private, no-store"
    response["X-Robots-Tag"] = "noindex, nofollow, noarchive"
    response["Referrer-Policy"] = "no-referrer"
    return response


class _PublicView(APIView):
    authentication_classes = []  # the token is the credential; no session, so no CSRF surface
    permission_classes = []


class ProposalAccessView(_PublicView):
    throttle_classes = [ProposalAccessThrottle]

    @extend_schema(responses=inline_serializer("PublicProposal", {"document": serializers.DictField(), "state": serializers.DictField()}))
    def get(self, request, token: str):
        link = services.find_link(token)
        services.record_view(link, request)
        link = services.find_link(token)  # reload state after a SENT -> VIEWED change
        return _private(Response({"document": client_document(link.version), "state": services.public_state(link)}))


class ProposalPdfView(_PublicView):
    throttle_classes = [ProposalAccessThrottle]

    @extend_schema(responses={(200, "application/pdf"): bytes})
    def get(self, request, token: str):
        link = services.find_link(token)
        v = link.version
        response = file_response(v.pdf_file, f"{v.proposal.proposal_number}-v{v.version_number}.pdf", "application/pdf")
        return _private(response)


class ProposalRespondView(_PublicView):
    throttle_classes = [ProposalResponseThrottle]

    @extend_schema(request=RespondSerializer, responses=inline_serializer("PublicProposalResponse", {"state": serializers.DictField()}))
    def post(self, request, token: str):
        link = services.find_link(token)
        s = RespondSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        services.respond(link, s.validated_data, request)
        link = services.find_link(token)
        return _private(Response({"state": services.public_state(link)}, status=status.HTTP_201_CREATED))


class ProposalCommentView(_PublicView):
    throttle_classes = [ProposalResponseThrottle]

    @extend_schema(request=PublicCommentSerializer, responses=inline_serializer("PublicProposalComment", {"ok": serializers.BooleanField()}))
    def post(self, request, token: str):
        link = services.find_link(token)
        s = PublicCommentSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        services.add_comment(link, s.validated_data, request)
        return _private(Response({"ok": True}, status=status.HTTP_201_CREATED))
