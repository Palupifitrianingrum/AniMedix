from django.core.cache import cache
from rest_framework.test import APITestCase

from .models import User, VetProfile
from .permissions import IsVerifiedVet  # noqa: F401


def mk(role, email, **extra):
    return User.objects.create_user(email, "x", full_name=role, role=role, **extra, username=email.split("@")[0])


class VetVerificationTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.admin = mk("admin", "a@x.co")
        self.vet = mk("dokter", "d@x.co")
        self.profile = VetProfile.objects.create(user=self.vet, license_number="V1")
        self.other = VetProfile.objects.create(user=mk("dokter", "d2@x.co"), license_number="V2",
                                               verification_status="verified")
        self.url = "/api/admin/vets/"

    def test_only_admin_can_access(self):
        self.assertEqual(self.client.get(self.url).status_code, 401)
        for u in (self.vet, mk("peternak", "p@x.co")):
            self.client.force_authenticate(u)
            self.assertEqual(self.client.get(self.url).status_code, 403)
            self.assertEqual(self.client.post(f"{self.url}{self.profile.id}/verify/").status_code, 403)
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.verification_status, "pending")

    def test_list_filter_by_status(self):
        self.client.force_authenticate(self.admin)
        r = self.client.get(self.url, {"status": "pending"})
        self.assertEqual([v["email"] for v in r.data["results"]], ["d@x.co"])
        self.assertEqual(self.client.get(self.url).data["count"], 2)

    def test_verify_and_reject(self):
        self.client.force_authenticate(self.admin)
        r = self.client.post(f"{self.url}{self.profile.id}/verify/")
        self.assertEqual(r.data["verification_status"], "verified")
        self.assertTrue(IsVerifiedVet().has_permission(type("R", (), {"user": self.vet})(), None))
        r = self.client.post(f"{self.url}{self.profile.id}/reject/")
        self.assertEqual(r.data["verification_status"], "rejected")
        self.assertEqual(self.client.post(f"{self.url}{self.profile.id}/verify/").status_code, 200)

    def test_vet_sets_document_url_but_cannot_self_verify(self):
        self.client.force_authenticate(self.vet)
        r = self.client.patch("/api/users/me/", {"verification_document_url": "https://x.co/sip.pdf",
                                                  "verification_status": "verified"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["vet_profile"]["verification_document_url"], "https://x.co/sip.pdf")
        self.assertEqual(r.data["vet_profile"]["verification_status"], "pending")
        self.client.force_authenticate(mk("peternak", "p@x.co"))
        r = self.client.patch("/api/users/me/", {"verification_document_url": "https://x.co/a"}, format="json")
        self.assertEqual(r.status_code, 400)
