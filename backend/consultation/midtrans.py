import base64
import hashlib
import hmac
import json
import urllib.error
import urllib.request

from django.conf import settings


class MidtransError(Exception):
    """Gagal berkomunikasi dengan API Midtrans."""


def verify_signature(order_id: str, status_code: str, gross_amount: str, signature_key: str) -> bool:
    key = settings.MIDTRANS_SERVER_KEY
    if not key or not signature_key:
        return False
    raw = f"{order_id}{status_code}{gross_amount}{key}"
    expected = hashlib.sha512(raw.encode()).hexdigest()
    return hmac.compare_digest(expected, signature_key)


def create_qris_charge(payment) -> str:
    key = settings.MIDTRANS_SERVER_KEY
    if not key:
        raise MidtransError("MIDTRANS_SERVER_KEY belum dikonfigurasi.")
    host = "api.midtrans.com" if settings.MIDTRANS_IS_PRODUCTION else "api.sandbox.midtrans.com"
    url = f"https://{host}/v2/charge"
    payload = json.dumps(
        {
            "payment_type": "qris",
            "transaction_details": {"order_id": payment.order_id, "gross_amount": int(payment.amount)},
        }
    ).encode()
    auth = base64.b64encode(f"{key}:".encode()).decode()
    req = urllib.request.Request(
        url,
        data=payload,
        headers={"Content-Type": "application/json", "Accept": "application/json", "Authorization": f"Basic {auth}"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode())
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        raise MidtransError("Gagal membuat transaksi QRIS Midtrans.") from exc

    for action in data.get("actions", []):
        if action.get("name") == "generate-qr-code" and action.get("url"):
            return action["url"]
    raise MidtransError(data.get("status_message") or "URL QRIS tidak ditemukan di respons Midtrans.")


def get_transaction_status(order_id: str) -> str | None:
    """Cek status transaksi langsung ke API Midtrans sebagai cadangan jika webhook belum masuk."""
    key = settings.MIDTRANS_SERVER_KEY
    if not key or not order_id:
        return None
    host = "api.midtrans.com" if settings.MIDTRANS_IS_PRODUCTION else "api.sandbox.midtrans.com"
    url = f"https://{host}/v2/{order_id}/status"
    auth = base64.b64encode(f"{key}:".encode()).decode()
    req = urllib.request.Request(
        url,
        headers={"Accept": "application/json", "Authorization": f"Basic {auth}"},
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode())
        return data.get("transaction_status")
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError):
        return None
