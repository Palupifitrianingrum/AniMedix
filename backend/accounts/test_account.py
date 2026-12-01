import io
import shutil
import tempfile

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from PIL import Image
from rest_framework.test import APITestCase

from .models import User

PASSWORD = "rahasia-kuat-123"
BARU = "sandi-baru-456xyz"
MEDIA = tempfile.mkdtemp()


def png(size=(4, 4)):
    buf = io.BytesIO()
    Image.new("RGB", size).save(buf, "PNG")
    return SimpleUploadedFile("a.png", buf.getvalue(), content_type="image/png")


def mk(role, email, **extra):
    extra.setdefault("email_verified", True)
    return User.objects.create_user(email, PASSWORD, full_name=role, role=role,
                                    username=email.split("@")[0], **extra)


def login(client, who):
    return client.post("/api/auth/login/", {"login": who, "password": PASSWORD}, format="json")


@override_settings(MEDIA_ROOT=MEDIA)
class AccountTests(APITestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA, ignore_errors=True)

    def setUp(self):
        cache.clear()
        self.user = mk("peternak", "budi@x.co")
        self.client.force_authenticate(self.user)

    def test_profile_address_bio_avatar(self):
        r = self.client.patch("/api/users/me/", {"address": "Sleman", "bio": "Peternak sapi",
                                                  "avatar": png()}, format="multipart")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data["address"], r.data["bio"]), ("Sleman", "Peternak sapi"))
        self.assertTrue(r.data["avatar"].startswith("http") and r.data["avatar"].endswith(".png"))
        r = self.client.patch("/api/users/me/", {"avatar": None}, format="json")
        self.assertIsNone(r.data["avatar"])

    def test_avatar_rejects_non_image_and_oversize(self):
        bad = SimpleUploadedFile("a.png", b"bukan gambar", content_type="image/png")
        self.assertEqual(self.client.patch("/api/users/me/", {"avatar": bad}, format="multipart").status_code, 400)
        big = SimpleUploadedFile("b.png", png().read() + b"0" * (2 * 1024 * 1024), content_type="image/png")
        r = self.client.patch("/api/users/me/", {"avatar": big}, format="multipart")
        self.assertEqual(r.status_code, 400)
        self.assertIn("avatar", r.data["errors"])

    def test_username_is_not_editable(self):
        r = self.client.patch("/api/users/me/", {"username": "hacker"}, format="json")
        self.assertEqual(r.data["username"], "budi")

    def test_change_password(self):
        refresh = login(self.client, "budi@x.co").data["refresh"]
        url = "/api/users/me/password/"
        wrong = self.client.post(url, {"current_password": "salah", "new_password": BARU}, format="json")
        self.assertEqual(wrong.status_code, 400)
        weak = self.client.post(url, {"current_password": PASSWORD, "new_password": "12345678"}, format="json")
        self.assertEqual(weak.status_code, 400)
        ok = self.client.post(url, {"current_password": PASSWORD, "new_password": BARU}, format="json")
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(login(self.client, "budi@x.co").status_code, 401)  # password lama tak berlaku
        self.assertEqual(self.client.post("/api/auth/login/", {"login": "budi", "password": BARU},
                                          format="json").status_code, 200)
        reuse = self.client.post("/api/auth/token/refresh/", {"refresh": refresh}, format="json")
        self.assertEqual(reuse.status_code, 401)  # sesi lama dicabut

    def test_change_password_requires_auth(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.post("/api/users/me/password/", {}, format="json").status_code, 401)


class SuspendTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.admin = mk("admin", "adm@x.co")
        self.user = mk("peternak", "budi@x.co")

    def test_suspend_blocks_login_access_and_refresh_until_activated(self):
        tokens = login(self.client, "budi@x.co").data
        self.client.force_authenticate(self.admin)
        r = self.client.post(f"/api/admin/users/{self.user.id}/suspend/")
        self.assertEqual(r.data, {"id": str(self.user.id), "is_active": False})

        self.client.force_authenticate(None)
        self.assertEqual(login(self.client, "budi").status_code, 401)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        self.assertEqual(self.client.get("/api/users/me/").status_code, 401)
        self.client.credentials()
        self.assertEqual(self.client.post("/api/auth/token/refresh/", {"refresh": tokens["refresh"]},
                                          format="json").status_code, 401)

        self.client.force_authenticate(self.admin)
        self.client.post(f"/api/admin/users/{self.user.id}/activate/")
        self.client.force_authenticate(None)
        self.assertEqual(login(self.client, "budi").status_code, 200)

    def test_only_admin_and_not_self(self):
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.post(f"/api/admin/users/{self.admin.id}/suspend/").status_code, 403)
        self.client.force_authenticate(self.admin)
        r = self.client.post(f"/api/admin/users/{self.admin.id}/suspend/")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data["errors"], None)
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.is_active)
