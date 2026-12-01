from rest_framework.views import exception_handler


def api_exception_handler(exc, context):
    """Semua error: {"detail": str, "errors": {...}|null}."""
    response = exception_handler(exc, context)
    if response is None:
        return None
    data = response.data
    if isinstance(data, dict) and "detail" in data:
        response.data = {"detail": str(data["detail"]), "errors": None}
    else:
        response.data = {"detail": "Data tidak valid.", "errors": data}
    return response
