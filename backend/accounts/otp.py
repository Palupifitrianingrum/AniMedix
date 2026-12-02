import hashlib
import hmac
import secrets
from datetime import timedelta

from django.conf import settings
from django.core.cache import cache
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import APIException

from .models import EmailOTP

OTP_TTL = timedelta(minutes=10)
OTP_MAX_ATTEMPTS = 5
OTP_RESEND_COOLDOWN = timedelta(seconds=60)
OTP_HOURLY_LIMIT = 5

_SUBJECTS = {
    "verify_email": "Kode Verifikasi Email AniMedix",
    "reset_password": "Kode Reset Password AniMedix",
}


class OTPCooldownError(APIException):
    """Dilempar saat permintaan kirim ulang OTP masih dalam masa jeda 60 detik atau batas per jam."""

    status_code = 429
    default_code = "throttled"
    default_detail = "Tunggu sebentar sebelum meminta kode OTP baru."


def check_email_rate_limit(email: str, purpose: str) -> None:
    """Batasi maksimal 5 permintaan OTP per jam per email."""
    key = f"otp_rate:{purpose}:{email.lower()}"
    count = cache.get(key, 0)
    if count >= OTP_HOURLY_LIMIT:
        raise OTPCooldownError("Terlalu banyak permintaan OTP. Coba lagi dalam 1 jam.")
    if count == 0:
        cache.set(key, 1, timeout=3600)
    else:
        cache.incr(key)


def hash_otp(code: str) -> str:
    return hmac.new(settings.SECRET_KEY.encode(), code.encode(), hashlib.sha256).hexdigest()


@transaction.atomic
def issue_otp(user, purpose: str, *, enforce_cooldown: bool = False) -> EmailOTP:
    """Buat OTP 6 digit baru, hanguskan kode lama, lalu kirim lewat email."""
    now = timezone.now()
    if enforce_cooldown:
        recent = EmailOTP.objects.filter(user=user, purpose=purpose, created_at__gt=now - OTP_RESEND_COOLDOWN).exists()
        if recent:
            raise OTPCooldownError("Tunggu 60 detik sebelum meminta kode baru.")
        check_email_rate_limit(user.email, purpose)

    # kode lama otomatis hangus saat kode baru dibuat
    EmailOTP.objects.filter(user=user, purpose=purpose, used_at__isnull=True).update(used_at=now)
    code = f"{secrets.randbelow(1_000_000):06d}"
    otp = EmailOTP.objects.create(
        user=user,
        purpose=purpose,
        code_hash=hash_otp(code),
        expires_at=now + OTP_TTL,
    )
    # kirim di dalam transaksi agar jika SMTP gagal, OTP tidak tersimpan sia-sia
    send_otp_email(user.email, code, purpose)
    return otp


def send_otp_email(email: str, code: str, purpose: str) -> None:
    subject = _SUBJECTS[purpose]
    action = "verifikasi email" if purpose == "verify_email" else "reset password"
    body = (
        f"Kode OTP {action} AniMedix Anda: {code}\n\n"
        f"Kode berlaku selama 10 menit. Jangan bagikan kode ini kepada siapa pun."
    )
    send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [email], fail_silently=False)


@transaction.atomic
def verify_otp(user, purpose: str, code: str) -> bool:
    """Verifikasi OTP 6 digit. Maksimal 5 kali salah sebelum hangus."""
    now = timezone.now()
    otp = (
        EmailOTP.objects.select_for_update()
        .filter(user=user, purpose=purpose, used_at__isnull=True)
        .order_by("-created_at")
        .first()
    )
    if not otp or otp.expires_at < now:
        return False

    otp.attempts += 1
    if hmac.compare_digest(otp.code_hash, hash_otp(code.strip())):
        otp.used_at = now
        otp.save(update_fields=["attempts", "used_at"])
        return True

    if otp.attempts >= OTP_MAX_ATTEMPTS:
        otp.used_at = now
        otp.save(update_fields=["attempts", "used_at"])
    else:
        otp.save(update_fields=["attempts"])
    return False
