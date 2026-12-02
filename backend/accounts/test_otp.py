import re
from datetime import timedelta

from django.core import mail
from django.core.cache import cache
from django.core.management import call_command
from django.utils import timezone
from rest_framework.test import APITestCase

from .models import EmailOTP, User

PETERNAK = {
    "username": "budi_otp",
    "full_name": "Budi OTP",
    "email": "budi.otp@example.com",
    "password": "rahasia-kuat-123",
    "role": "peternak",
}


def last_otp_code():
    return re.search(r"\b(\d{6})\b", mail.outbox[-1].body).group(1)


class OTPTests(APITestCase):
    def setUp(self):
        cache.clear()
        mail.outbox.clear()

    def test_register_login_blocked_until_verified(self):
        r = self.client.post("/api/auth/register/", PETERNAK, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(len(mail.outbox), 1)

        login_unverified = self.client.post(
            "/api/auth/login/", {"login": PETERNAK["email"], "password": PETERNAK["password"]}, format="json"
        )
        self.assertEqual(login_unverified.status_code, 403)
        self.assertEqual(login_unverified.data.get("code"), "email_not_verified")

        code = last_otp_code()
        verify = self.client.post(
            "/api/auth/verify-email/", {"email": PETERNAK["email"], "code": code}, format="json"
        )
        self.assertEqual(verify.status_code, 200)
        self.assertTrue(verify.data["access"] and verify.data["refresh"])

        login_ok = self.client.post(
            "/api/auth/login/", {"login": PETERNAK["username"], "password": PETERNAK["password"]}, format="json"
        )
        self.assertEqual(login_ok.status_code, 200)

    def test_otp_max_attempts_and_expiry(self):
        self.client.post("/api/auth/register/", PETERNAK, format="json")
        code = last_otp_code()

        for _ in range(5):
            r = self.client.post(
                "/api/auth/verify-email/", {"email": PETERNAK["email"], "code": "000000"}, format="json"
            )
            self.assertEqual(r.status_code, 400)

        # setelah 5 kali salah, kode benar pun sudah hangus
        burn = self.client.post(
            "/api/auth/verify-email/", {"email": PETERNAK["email"], "code": code}, format="json"
        )
        self.assertEqual(burn.status_code, 400)

        # simulasi kedaluwarsa pada OTP baru
        EmailOTP.objects.update(created_at=timezone.now() - timedelta(seconds=65))
        self.client.post("/api/auth/resend-otp/", {"email": PETERNAK["email"]}, format="json")
        new_code = last_otp_code()
        EmailOTP.objects.filter(used_at__isnull=True).update(expires_at=timezone.now() - timedelta(minutes=1))
        expired = self.client.post(
            "/api/auth/verify-email/", {"email": PETERNAK["email"], "code": new_code}, format="json"
        )
        self.assertEqual(expired.status_code, 400)

    def test_resend_otp_cooldown_and_hourly_limit(self):
        self.client.post("/api/auth/register/", PETERNAK, format="json")
        first_code = last_otp_code()

        too_soon = self.client.post("/api/auth/resend-otp/", {"email": PETERNAK["email"]}, format="json")
        self.assertEqual(too_soon.status_code, 429)

        for _ in range(5):
            EmailOTP.objects.update(created_at=timezone.now() - timedelta(seconds=65))
            r = self.client.post("/api/auth/resend-otp/", {"email": PETERNAK["email"]}, format="json")
            self.assertEqual(r.status_code, 200)

        # kode pertama sudah hangus oleh resend
        old_try = self.client.post(
            "/api/auth/verify-email/", {"email": PETERNAK["email"], "code": first_code}, format="json"
        )
        self.assertEqual(old_try.status_code, 400)

        # permintaan ke-6 dalam 1 jam ditolak throttle
        EmailOTP.objects.update(created_at=timezone.now() - timedelta(seconds=65))
        over_limit = self.client.post("/api/auth/resend-otp/", {"email": PETERNAK["email"]}, format="json")
        self.assertEqual(over_limit.status_code, 429)

    def test_register_overwrites_unverified_account(self):
        self.client.post("/api/auth/register/", PETERNAK, format="json")
        updated = {**PETERNAK, "username": "budi_baru", "password": "password-baru-789"}
        r = self.client.post("/api/auth/register/", updated, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(User.objects.filter(email=PETERNAK["email"]).count(), 1)

        code = last_otp_code()
        v = self.client.post("/api/auth/verify-email/", {"email": PETERNAK["email"], "code": code}, format="json")
        self.assertEqual(v.status_code, 200)
        self.assertEqual(v.data["user"]["username"], "budi_baru")

    def test_forgot_and_reset_password_flow(self):
        self.client.post("/api/auth/register/", PETERNAK, format="json")
        # belum verifikasi -> tidak kirim email reset, respons tetap 200 seragam
        r_unverified = self.client.post("/api/auth/forgot-password/", {"email": PETERNAK["email"]}, format="json")
        r_unknown = self.client.post("/api/auth/forgot-password/", {"email": "tidak@ada.com"}, format="json")
        self.assertEqual(r_unverified.status_code, 200)
        self.assertEqual(r_unverified.data, r_unknown.data)
        self.assertEqual(len(mail.outbox), 1)

        # verifikasi dulu, login untuk dapat refresh token lama
        v = self.client.post(
            "/api/auth/verify-email/", {"email": PETERNAK["email"], "code": last_otp_code()}, format="json"
        )
        old_refresh = v.data["refresh"]

        r_forgot = self.client.post("/api/auth/forgot-password/", {"email": PETERNAK["email"]}, format="json")
        self.assertEqual(r_forgot.status_code, 200)
        self.assertEqual(len(mail.outbox), 2)
        reset_code = last_otp_code()

        new_pw = "sandi-reset-aman-999"
        r_reset = self.client.post(
            "/api/auth/reset-password/",
            {"email": PETERNAK["email"], "code": reset_code, "new_password": new_pw},
            format="json",
        )
        self.assertEqual(r_reset.status_code, 200)

        # sesi lama dicabut, password lama ditolak, password baru bisa login
        self.assertEqual(self.client.post("/api/auth/token/refresh/", {"refresh": old_refresh}, format="json").status_code, 401)
        self.assertEqual(
            self.client.post("/api/auth/login/", {"login": PETERNAK["email"], "password": PETERNAK["password"]}).status_code,
            401,
        )
        self.assertEqual(
            self.client.post("/api/auth/login/", {"login": PETERNAK["email"], "password": new_pw}).status_code,
            200,
        )

    def test_cleanup_unverified_users_command(self):
        old_unverified = User.objects.create_user("old@x.co", "pass12345", username="old_u", full_name="Old", role="peternak")
        User.objects.filter(pk=old_unverified.pk).update(created_at=timezone.now() - timedelta(days=8))

        fresh_unverified = User.objects.create_user("new@x.co", "pass12345", username="new_u", full_name="New", role="peternak")
        old_verified = User.objects.create_user(
            "ver@x.co", "pass12345", username="ver_u", full_name="Ver", role="peternak", email_verified=True
        )
        User.objects.filter(pk=old_verified.pk).update(created_at=timezone.now() - timedelta(days=10))

        call_command("cleanup_unverified_users")
        self.assertFalse(User.objects.filter(pk=old_unverified.pk).exists())
        self.assertTrue(User.objects.filter(pk=fresh_unverified.pk).exists())
        self.assertTrue(User.objects.filter(pk=old_verified.pk).exists())
