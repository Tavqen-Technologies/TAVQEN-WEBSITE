"""Consistent JSON error envelope for every API error.

{"error": {"message": str, "code": str, "fields": {...optional}}}
"""

from rest_framework.views import exception_handler


def api_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is None:
        return None
    data = response.data
    if isinstance(data, dict) and "detail" in data and len(data) == 1:
        detail = data["detail"]
        payload = {"error": {"message": str(detail), "code": getattr(detail, "code", "error")}}
    else:
        payload = {
            "error": {
                "message": "Please correct the highlighted fields.",
                "code": "invalid",
                "fields": data,
            }
        }
    response.data = payload
    return response
