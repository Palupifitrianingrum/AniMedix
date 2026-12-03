import io
import shutil
import tempfile

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from PIL import Image
from rest_framework.test import APITestCase

from accounts.models import User

MEDIA = tempfile.mkdtemp()


def png():
    buf = io.BytesIO()
    Image.new("RGB", (4, 4)).save(buf, "PNG")
    return SimpleUploadedFile("sapi.png", buf.getvalue(), content_type="image/png")


def mk_user(role, email):
    return User.objects.create_user(
        email, "rahasia-123", username=email.split("@")[0], full_name=role, role=role, email_verified=True
    )


@override_settings(MEDIA_ROOT=MEDIA)
class AnimalTests(APITestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA, ignore_errors=True)

    def setUp(self):
        self.peternak = mk_user("peternak", "andi@x.co")
        self.other = mk_user("peternak", "budi@x.co")
        self.dokter = mk_user("dokter", "vet@x.co")
        self.client.force_authenticate(self.peternak)

    def test_create_auto_tag_and_unique_per_owner(self):
        r1 = self.client.post(
            "/api/animals/",
            {"name_or_code": "Sapi Merah", "species": "sapi_kerbau", "breed": "Limousin", "history": "Sehat"},
            format="json",
        )
        self.assertEqual(r1.status_code, 201, r1.data)
        self.assertEqual(r1.data["tag_id"], "SK-001")

        r2 = self.client.post("/api/animals/", {"name_or_code": "Kambing A", "species": "kambing_domba"}, format="json")
        self.assertEqual(r2.data["tag_id"], "KD-001")

        r3 = self.client.post("/api/animals/", {"name_or_code": "Ayam A", "species": "ayam"}, format="json")
        self.assertEqual(r3.data["tag_id"], "AY-001")

        # duplikat tag untuk pemilik yang sama ditolak (tidak peka huruf besar-kecil)
        dup = self.client.post(
            "/api/animals/", {"name_or_code": "Sapi 2", "species": "sapi_kerbau", "tag_id": "sk-001"}, format="json"
        )
        self.assertEqual(dup.status_code, 400)
        self.assertIn("tag_id", dup.data["errors"])

        # pemilik lain boleh memakai tag SK-001
        self.client.force_authenticate(self.other)
        other_r = self.client.post("/api/animals/", {"name_or_code": "Sapi Budi", "species": "sapi_kerbau"}, format="json")
        self.assertEqual(other_r.status_code, 201)
        self.assertEqual(other_r.data["tag_id"], "SK-001")

    def test_species_validation_and_photo_upload(self):
        bad_species = self.client.post("/api/animals/", {"name_or_code": "Kucing", "species": "kucing"}, format="json")
        self.assertEqual(bad_species.status_code, 400)

        bad_photo = SimpleUploadedFile("x.png", b"bukan gambar", content_type="image/png")
        r_bad = self.client.post(
            "/api/animals/", {"name_or_code": "Sapi", "species": "sapi_kerbau", "photo": bad_photo}, format="multipart"
        )
        self.assertEqual(r_bad.status_code, 400)

        r_ok = self.client.post(
            "/api/animals/", {"name_or_code": "Sapi", "species": "sapi_kerbau", "photo": png()}, format="multipart"
        )
        self.assertEqual(r_ok.status_code, 201)
        self.assertTrue(r_ok.data["photo"].endswith(".png"))

        big = SimpleUploadedFile("big.png", png().read() + b"0" * (5 * 1024 * 1024), content_type="image/png")
        r_big = self.client.patch(f"/api/animals/{r_ok.data['id']}/", {"photo": big}, format="multipart")
        self.assertEqual(r_big.status_code, 400)

    def test_filter_search_and_permissions(self):
        a1 = self.client.post(
            "/api/animals/", {"name_or_code": "Si Putih", "species": "sapi_kerbau", "breed": "Brahman"}, format="json"
        ).data
        self.client.post(
            "/api/animals/", {"name_or_code": "Udang Vaname", "species": "udang_tambak", "breed": "Vaname"}, format="json"
        )

        by_species = self.client.get("/api/animals/?species=udang_tambak")
        self.assertEqual(by_species.data["count"], 1)
        self.assertEqual(by_species.data["results"][0]["species"], "udang_tambak")

        by_search = self.client.get("/api/animals/?search=Brahman")
        self.assertEqual(by_search.data["count"], 1)
        self.assertEqual(by_search.data["results"][0]["id"], a1["id"])
        self.assertIsNone(by_search.data["results"][0]["latest_status"])

        # peternak lain hanya melihat miliknya sendiri dan ditolak 403 saat mengakses milik orang lain
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get("/api/animals/").data["count"], 0)
        self.assertEqual(self.client.get(f"/api/animals/{a1['id']}/").status_code, 403)
        self.assertEqual(self.client.patch(f"/api/animals/{a1['id']}/", {"breed": "X"}).status_code, 403)
        self.assertEqual(self.client.delete(f"/api/animals/{a1['id']}/").status_code, 403)

        # dokter tidak boleh mengakses /api/animals/
        self.client.force_authenticate(self.dokter)
        self.assertEqual(self.client.get("/api/animals/").status_code, 403)
