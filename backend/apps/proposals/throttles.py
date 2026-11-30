"""Per-IP limits for the public proposal endpoints (separate scopes)."""

from apps.core.throttles import _IpThrottle


class ProposalAccessThrottle(_IpThrottle):
    scope = "proposal_access"


class ProposalResponseThrottle(_IpThrottle):
    scope = "proposal_response"


class ProposalSendThrottle(_IpThrottle):
    """Staff sending / resending proposal emails."""

    scope = "proposal_send"
