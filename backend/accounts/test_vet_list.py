from django.core.cache import cache
from rest_framework.test import APITestCase

from .models import User, VetProfile


def mk(role, email, name=None):
    return User.objects.create_user(email, "x", full_name=name or role, role=role, phone="081234567890", username=email.split("@")[0])


class VetListTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.sapi = self.vet("a@x.co", "drh. Andi", "Sapi", "verified")
        self.unggas = self.vet("b@x.co", "drh. Bela", "Unggas", "verified")
        self.vet("c@x.co", "drh. Citra", "Sapi", "pending")
        self.vet("d@x.co", "drh. Dedi", "Sapi", "rejected")
        self.url = "/api/vets/"

    def vet(self, email, name, spec, status):
        u = mk("dokter", email, name)
        VetProfile.objects.create(user=u, specialization=spec, verification_status=status, city="Sleman", fee=50000)
        return u

    def test_only_peternak_can_list(self):
        self.assertEqual(self.client.get(self.url).status_code, 401)
        for u in (self.sapi, mk("admin", "adm@x.co")):
            self.client.force_authenticate(u)
            self.assertEqual(self.client.get(self.url).status_code, 403)

    def test_lists_only_verified_without_private_fields(self):
        self.client.force_authenticate(mk("peternak", "p@x.co"))
        r = self.client.get(self.url)
        self.assertEqual([v["full_name"] for v in r.data["results"]], ["drh. Andi", "drh. Bela"])
        self.assertEqual(r.data["results"][0]["id"], str(self.sapi.id))
        self.assertEqual(r.data["results"][0]["fee"], 50000)  # angka, bukan string
        self.assertEqual(
            set(r.data["results"][0]),
            {
                "id",
                "full_name",
                "specialization",
                "city",
                "experience_years",
                "fee",
                "is_online",
                "clinic",
                "rating",
                "consultation_count",
            },
        )

    def test_fee_falls_back_to_global_tarif(self):
        from core.models import AppSettings

        AppSettings.objects.update_or_create(pk=1, defaults={"tarif": 25000})
        self.sapi.vet_profile.fee = None
        self.sapi.vet_profile.save()
        self.client.force_authenticate(mk("peternak", "p@x.co"))
        fees = {v["full_name"]: v["fee"] for v in self.client.get(self.url).data["results"]}
        self.assertEqual(fees, {"drh. Andi": 25000, "drh. Bela": 50000})

    def test_filter_by_specialization(self):
        self.client.force_authenticate(mk("peternak", "p@x.co"))
        r = self.client.get(self.url, {"specialization": "sap"})
        self.assertEqual([v["full_name"] for v in r.data["results"]], ["drh. Andi"])
