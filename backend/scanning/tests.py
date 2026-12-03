import io
import json
import shutil
import tempfile
from unittest.mock import patch

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import override_settings
from PIL import Image
from rest_framework.test import APITestCase

from accounts.models import User
from livestock.models import Animal

from .llm import compress_image_512
from .ml import MLUnavailable
from .models import Disease, MedicalRecord, Scan

PRIV_MEDIA = tempfile.mkdtemp()


def jpg(size=(800, 600)):
    buf = io.BytesIO()
    Image.new("RGB", size, color="red").save(buf, "JPEG")
    return SimpleUploadedFile("sapi.jpg", buf.getvalue(), content_type="image/jpeg")


def mk_user(role, email):
    return User.objects.create_user(
        email, "rahasia-123", username=email.split("@")[0], full_name=role, role=role, email_verified=True
    )


MOCK_LLM_OK = (
    {
        "disease_code": "foot_and_mouth",
        "disease_name": "Penyakit Mulut dan Kuku (PMK)",
        "risk_level": "Tinggi",
        "confidence": 92,
        "summary": "Gejala sesuai PMK.",
        "care_hewan": ["Isolasi sapi"],
        "care_kandang": ["Disinfeksi kandang"],
        "care_lingkungan": ["Batasi lalu lintas ternak"],
        "care_pakan": ["Berikan pakan lunak"],
        "care_alami": [],
        "emergency_vet_advice": "Hubungi dokter hewan jika lepuh meluas.",
        "treatment_warnings": ["Jangan beri antibiotik tanpa resep."],
        "recommended_specialization": "ruminansia",
    },
    "gpt-4o",
    "ok",
)


@override_settings(PRIVATE_MEDIA_ROOT=PRIV_MEDIA)
class ScanningTests(APITestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(PRIV_MEDIA, ignore_errors=True)

    def setUp(self):
        cache.clear()
        call_command("seed_diseases")
        self.peternak = mk_user("peternak", "andi@x.co")
        self.other = mk_user("peternak", "budi@x.co")
        self.admin = mk_user("admin", "admin@x.co")
        self.client.force_authenticate(self.peternak)

    def test_compress_image_512_max_dimension(self):
        raw = jpg((1200, 900)).read()
        out = compress_image_512(raw)
        img = Image.open(io.BytesIO(out))
        self.assertLessEqual(max(img.size), 512)
        self.assertEqual(img.format, "JPEG")

    def test_scan_cv_species_auto_animal_and_medical_record(self):
        cv_mock = {"label": "foot_and_mouth", "confidence": 95.5, "probs": {"foot_and_mouth": 95.5, "healthy": 4.5}}
        with patch("scanning.views.predict_image", return_value=cv_mock), patch(
            "scanning.views.analyze_scan", return_value=MOCK_LLM_OK
        ):
            r = self.client.post(
                "/api/scans/",
                {
                    "image": jpg(),
                    "species": "sapi_kerbau",
                    "animal_name": "Si Merah",
                    "symptoms_text": "Sapi demam dan air liur berlebih",
                    "health_metrics": json.dumps({"suhu_c": 40.2}),
                },
                format="multipart",
            )
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["status"], "done")
        self.assertTrue(r.data["animal"]["created"])
        self.assertEqual(r.data["animal"]["tag_id"], "SK-001")
        self.assertTrue(r.data["cv"]["available"])
        self.assertEqual(r.data["ai_status"], "ok")
        self.assertFalse(r.data["needs_review"])
        self.assertTrue(MedicalRecord.objects.filter(animal_id=r.data["animal"]["id"]).exists())

        # riwayat gabungan hewan memuat scan dan medical record
        hist = self.client.get(f"/api/animals/{r.data['animal']['id']}/history/")
        self.assertEqual(hist.status_code, 200)
        self.assertEqual(len(hist.data["medical_records"]), 1)
        self.assertEqual(len(hist.data["scans"]), 1)

        # foto privat: pemilik boleh akses, orang lain ditolak
        sid = r.data["id"]
        self.assertEqual(self.client.get(f"/api/scans/{sid}/image/").status_code, 200)
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(f"/api/scans/{sid}/image/").status_code, 404)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.get(f"/api/scans/{sid}/image/").status_code, 200)

    def test_non_cv_species_and_fallback_when_azure_unconfigured(self):
        # kambing_domba tidak punya model CV -> predict_image mengembalikan None, Azure unconfigured -> fallback
        r = self.client.post(
            "/api/scans/",
            {"image": jpg(), "species": "kambing_domba", "symptoms_text": "Kambing lemas tidak mau makan"},
            format="multipart",
        )
        self.assertEqual(r.status_code, 201, r.data)
        self.assertFalse(r.data["cv"]["available"])
        self.assertEqual(r.data["ai_status"], "fallback")
        self.assertTrue(r.data["needs_review"])

    def test_ml_unavailable_returns_503_and_word_limit(self):
        too_long = "kata " * 201
        r_word = self.client.post(
            "/api/scans/", {"image": jpg(), "species": "sapi_kerbau", "symptoms_text": too_long}, format="multipart"
        )
        self.assertEqual(r_word.status_code, 400)

        with patch("scanning.views.predict_image", side_effect=MLUnavailable("ML down")):
            r_503 = self.client.post(
                "/api/scans/",
                {"image": jpg(), "species": "sapi_kerbau", "symptoms_text": "Sapi pincang"},
                format="multipart",
            )
        self.assertEqual(r_503.status_code, 503)
        self.assertEqual(Scan.objects.filter(status="failed").count(), 1)
