import json
import urllib.error
import urllib.request
import uuid

from django.conf import settings


class MLUnavailable(Exception):
    """Service ML sedang tidak tersedia atau gagal merespons."""


def predict_image(species: str, image_bytes: bytes, filename: str = "scan.jpg") -> dict | None:
    """Panggil service ML untuk jenis ternak yang punya model CV. Mengembalikan None jika non-CV."""
    if species not in settings.CV_SPECIES:
        return None

    boundary = uuid.uuid4().hex
    parts = [
        f'--{boundary}\r\nContent-Disposition: form-data; name="species"\r\n\r\n{species}\r\n'.encode(),
        (
            f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="{filename}"\r\n'
            f"Content-Type: application/octet-stream\r\n\r\n"
        ).encode()
        + image_bytes
        + f"\r\n--{boundary}--\r\n".encode(),
    ]
    body = b"".join(parts)
    url = f"{settings.ML_SERVICE_URL.rstrip('/')}/predict/image"
    req = urllib.request.Request(
        url,
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return json.loads(resp.read().decode())
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        raise MLUnavailable("Layanan deteksi gambar (ML) sedang tidak tersedia.") from exc
