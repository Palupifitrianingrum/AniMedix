from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import User

from .models import EducationArticle


class EducationTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            "admin@x.co", "rahasia-123", username="admin", full_name="Admin", role="admin", email_verified=True
        )
        EducationArticle.objects.create(
            author=self.admin,
            title="Mengenal PMK",
            slug="mengenal-pmk",
            summary="Ringkasan PMK",
            category="Penyakit",
            content="Isi lengkap",
            read_minutes=5,
            featured=True,
            published_at=timezone.now(),
        )
        EducationArticle.objects.create(
            author=self.admin,
            title="Draft Artikel",
            slug="draft-artikel",
            category="Penyakit",
            content="Belum terbit",
            published_at=None,
        )

    def test_public_sees_only_published_and_lookup_by_slug(self):
        r = self.client.get("/api/education/?featured=true")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["count"], 1)
        self.assertEqual(r.data["results"][0]["slug"], "mengenal-pmk")

        detail = self.client.get("/api/education/mengenal-pmk/")
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.data["read_minutes"], 5)
        self.assertEqual(self.client.get("/api/education/draft-artikel/").status_code, 404)
