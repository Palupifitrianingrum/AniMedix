from rest_framework.test import APITestCase

from accounts.models import User

from .models import Clinic


class ClinicTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            "admin@x.co", "rahasia-123", username="admin", full_name="Admin", role="admin", email_verified=True
        )
        self.c_sleman = Clinic.objects.create(
            name="Klinik Sleman",
            address="Jl. Kaliurang",
            province="DIY",
            regency="Sleman",
            district="Depok",
            latitude=-7.750000,
            longitude=110.380000,
            services=["Vaksinasi"],
            rating=4.8,
        )
        self.c_jakarta = Clinic.objects.create(
            name="Klinik Jakarta",
            address="Jl. Sudirman",
            province="DKI Jakarta",
            regency="Jakarta Selatan",
            district="Setiabudi",
            latitude=-6.208763,
            longitude=106.845599,
            rating=4.5,
        )

    def test_public_list_filter_and_haversine_nearest(self):
        r = self.client.get("/api/clinics/?province=DIY")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["count"], 1)

        # koordinat dekat Yogyakarta -> Sleman harus paling dekat
        near = self.client.get("/api/clinics/?lat=-7.7956&lng=110.3695")
        self.assertEqual(near.status_code, 200)
        self.assertEqual(near.data["results"][0]["id"], str(self.c_sleman.id))
        self.assertLess(near.data["results"][0]["distance_km"], 10)

        within = self.client.get("/api/clinics/?lat=-7.7956&lng=110.3695&radius_km=20")
        self.assertEqual(within.data["count"], 1)

    def test_only_admin_can_create_clinic(self):
        payload = {
            "name": "Klinik Baru",
            "address": "Jl. Baru",
            "latitude": "-7.800000",
            "longitude": "110.360000",
        }
        self.assertEqual(self.client.post("/api/clinics/", payload, format="json").status_code, 401)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.post("/api/clinics/", payload, format="json").status_code, 201)
