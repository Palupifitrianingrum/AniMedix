from rest_framework.exceptions import APIException
from rest_framework.views import exception_handler


class BadRequest(APIException):
    """400 dengan pesan tunggal: {\"detail\": msg, \"errors\": null}."""

    status_code = 400
    default_code = "bad_request"


def api_exception_handler(exc, context):
    """Semua error: {"detail": str, "errors": {...}|null}."""
    response = exception_handler(exc, context)
    if response is None:
        return None
    data = response.data
    if isinstance(data, dict) and "detail" in data:
        body = {"detail": str(data["detail"]), "errors": None}
        if getattr(exc, "default_code", None) == "email_not_verified":
            body["code"] = "email_not_verified"
        response.data = body
    else:
        response.data = {"detail": "Data tidak valid.", "errors": data}
    return response
