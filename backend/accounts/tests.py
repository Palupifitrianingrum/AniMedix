import re

from django.core import mail
from django.core.cache import cache
from django.db import IntegrityError
from rest_framework.test import APITestCase

from .models import User, VetProfile

PETERNAK = {"username": "Budi_S", "full_name": "Budi Santoso", "email": "Budi@Example.com", "password": "rahasia-kuat-123",
            "role": "peternak", "farm_scale": "kecil", "phone": "081234567890"}
DOKTER = {"username": "drh_sari", "full_name": "drh. Sari", "email": "sari@example.com",
          "password": "rahasia-kuat-123", "role": "dokter"}


def register_and_verify(client, data):
    r = client.post("/api/auth/register/", data, format="json")
    assert r.status_code == 201, r.data
    code = re.search(r"\b(\d{6})\b", mail.outbox[-1].body).group(1)
    v = client.post("/api/auth/verify-email/", {"email": data["email"], "code": code}, format="json")
    assert v.status_code == 200, v.data
    return v.data


class AuthTests(APITestCase):
    def setUp(self):
        cache.clear()  # throttle memakai cache

    def auth(self, token):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    def test_register_peternak_sends_otp_and_hides_password(self):
        r = self.client.post("/api/auth/register/", PETERNAK, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["user"]["email"], "budi@example.com")
        self.assertEqual(r.data["user"]["username"], "budi_s")
        self.assertNotIn("password", r.data["user"])
        self.assertNotIn("vet_profile", r.data["user"])
        self.assertNotIn("access", r.data)
        self.assertEqual(len(mail.outbox), 1)

    def test_register_dokter_creates_pending_vet_profile(self):
        r = self.client.post("/api/auth/register/", DOKTER, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["user"]["vet_profile"]["verification_status"], "pending")
        self.assertEqual(VetProfile.objects.count(), 1)

    def test_register_rejections(self):
        bad = [
            {**PETERNAK, "role": "admin"},
            {**PETERNAK, "password": "12345678"},
            {**PETERNAK, "phone": "123"},
            {**DOKTER, "farm_scale": "kecil"},
            {k: v for k, v in PETERNAK.items() if k != "username"},
            {**PETERNAK, "username": "a b"},
            {**PETERNAK, "username": "ab"},
        ]
        for body in bad:
            r = self.client.post("/api/auth/register/", body, format="json")
            self.assertEqual(r.status_code, 400, body)
        self.assertEqual(User.objects.count(), 0)

    def test_duplicate_username_is_case_insensitive(self):
        self.client.post("/api/auth/register/", PETERNAK, format="json")
        r = self.client.post("/api/auth/register/", {**PETERNAK, "email": "lain@example.com",
                                                      "username": "BUDI_s"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("username", r.data["errors"])
        with self.assertRaises(IntegrityError):
            User.objects.bulk_create([User(full_name="x", email="z@example.com", username="BUDI_S",
                                           role="peternak")])

    def test_duplicate_email_is_case_insensitive(self):
        register_and_verify(self.client, PETERNAK)
        r = self.client.post("/api/auth/register/", {**PETERNAK, "email": "BUDI@example.com"}, format="json")
        self.assertEqual(r.status_code, 400)
        with self.assertRaises(IntegrityError):  # constraint DB, bukan hanya validasi
            User.objects.bulk_create([User(full_name="x", email="BUDI@EXAMPLE.COM", role="peternak")])

    def test_login_ok_and_wrong_password_same_message_as_unknown_email(self):
        register_and_verify(self.client, PETERNAK)
        ok = self.client.post("/api/auth/login/", {"login": "BUDI@example.com", "password": PETERNAK["password"]})
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.data["user"]["role"], "peternak")
        wrong = self.client.post("/api/auth/login/", {"login": "budi@example.com", "password": "salah"})
        unknown = self.client.post("/api/auth/login/", {"login": "x@example.com", "password": "salah"})
        self.assertEqual((wrong.status_code, unknown.status_code), (401, 401))
        self.assertEqual(wrong.data, unknown.data)

    def test_login_by_username_any_case(self):
        register_and_verify(self.client, PETERNAK)
        ok = self.client.post("/api/auth/login/", {"login": "BUDI_s", "password": PETERNAK["password"]})
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.data["user"]["username"], "budi_s")
        bad = self.client.post("/api/auth/login/", {"login": "budi_s", "password": "salah"})
        self.assertEqual(bad.status_code, 401)

    def test_login_is_throttled(self):
        codes = [self.client.post("/api/auth/login/", {"login": "a@b.co", "password": "x"}).status_code
                 for _ in range(6)]
        self.assertEqual(codes[-1], 429)

    def test_full_flow_me_refresh_logout(self):
        tokens = register_and_verify(self.client, DOKTER)

        self.assertEqual(self.client.get("/api/users/me/").status_code, 401)
        self.auth(tokens["access"])
        me = self.client.get("/api/users/me/")
        self.assertEqual(me.data["email"], "sari@example.com")

        r = self.client.patch("/api/users/me/", {
            "full_name": "drh. Sari W", "specialization": "unggas",
            "email": "baru@example.com", "role": "admin", "verification_status": "verified",
        }, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["full_name"], "drh. Sari W")
        self.assertEqual(r.data["vet_profile"]["specialization"], "unggas")
        self.assertEqual(r.data["email"], "sari@example.com")  # field read-only diabaikan
        self.assertEqual(r.data["role"], "dokter")
        self.assertEqual(r.data["vet_profile"]["verification_status"], "pending")
        self.assertEqual(self.client.put("/api/users/me/", {}, format="json").status_code, 405)

        self.client.credentials()
        new = self.client.post("/api/auth/token/refresh/", {"refresh": tokens["refresh"]}, format="json")
        self.assertEqual(new.status_code, 200)
        reuse = self.client.post("/api/auth/token/refresh/", {"refresh": tokens["refresh"]}, format="json")
        self.assertEqual(reuse.status_code, 401)  # refresh lama sudah dirotasi

        self.auth(new.data["access"])
        out = self.client.post("/api/auth/logout/", {"refresh": new.data["refresh"]}, format="json")
        self.assertEqual(out.status_code, 205)
        self.client.credentials()
        after = self.client.post("/api/auth/token/refresh/", {"refresh": new.data["refresh"]}, format="json")
        self.assertEqual(after.status_code, 401)

    def test_patch_role_specific_fields(self):
        t = register_and_verify(self.client, PETERNAK)
        self.auth(t["access"])
        self.assertEqual(self.client.patch("/api/users/me/", {"specialization": "x"}, format="json").status_code, 400)
        r = self.client.patch("/api/users/me/", {"farm_scale": "besar"}, format="json")
        self.assertEqual(r.data["farm_scale"], "besar")
