from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import User
from consultation.models import Consultation, Payment
from livestock.models import Animal
from scanning.models import DetectionResult, Disease, Scan

from .models import ActivityLog, Notification


def mk_user(role, email, **extra):
    return User.objects.create_user(
        email, "rahasia-123", username=email.split("@")[0], full_name=role, role=role, email_verified=True, **extra
    )


class AdminPortalTests(APITestCase):
    def setUp(self):
        self.admin = mk_user("admin", "admin@x.co")
        self.peternak = mk_user("peternak", "andi@x.co", address="Sleman, DIY")
        self.vet = mk_user("dokter", "sari@x.co")

        self.animal = Animal.objects.create(user=self.peternak, tag_id="SK-001", name_or_code="Sapi A", species="sapi_kerbau")
        self.disease = Disease.objects.create(code="foot_and_mouth", name="PMK", severity_level="Tinggi")
        self.scan1 = Scan.objects.create(
            user=self.peternak, animal=self.animal, needs_review=True, region="Sleman"
        )
        self.scan2 = Scan.objects.create(
            user=self.peternak, animal=self.animal, needs_review=False, region="Sleman"
        )
        DetectionResult.objects.create(scan=self.scan1, disease=self.disease, confidence_score=90)
        DetectionResult.objects.create(scan=self.scan2, disease=self.disease, confidence_score=85)

        c = Consultation.objects.create(
            user=self.peternak, vet=self.vet, animal=self.animal, status="selesai", ended_at=timezone.now()
        )
        Payment.objects.create(
            consultation=c, order_id="AMX-TEST01", amount=50000, vet_commission=40000, status="paid", paid_at=timezone.now()
        )

    def test_non_admin_forbidden(self):
        self.client.force_authenticate(self.peternak)
        for path in (
            "/api/admin/users/",
            "/api/admin/transactions/",
            "/api/admin/scans/",
            "/api/admin/alerts/",
            "/api/admin/stats/",
            "/api/admin/logs/",
        ):
            self.assertEqual(self.client.get(path).status_code, 403, path)

    def test_admin_users_transactions_scans_and_logs(self):
        self.client.force_authenticate(self.admin)

        r_users = self.client.get("/api/admin/users/?role=peternak&search=andi")
        self.assertEqual(r_users.status_code, 200)
        self.assertEqual(r_users.data["count"], 1)
        self.assertEqual(r_users.data["results"][0]["animals_count"], 1)

        r_tx = self.client.get("/api/admin/transactions/?status=paid&is_disbursed=false")
        self.assertEqual(r_tx.status_code, 200)
        self.assertEqual(r_tx.data["count"], 1)
        self.assertEqual(r_tx.data["results"][0]["order_id"], "AMX-TEST01")
        self.assertIn("farmer_name", r_tx.data["results"][0])
        self.assertIn("notes", r_tx.data["results"][0])

        r_scans = self.client.get("/api/admin/scans/?needs_review=true")
        self.assertEqual(r_scans.data["count"], 1)
        self.assertEqual(r_scans.data["results"][0]["disease_name"], "PMK")
        self.assertIn("owner_name", r_scans.data["results"][0])

        r_patch = self.client.patch(
            f"/api/admin/scans/{self.scan1.id}/",
            {"review_status": "Ditinjau", "admin_advice": "Isolasi ternak"},
            format="json",
        )
        self.assertEqual(r_patch.status_code, 200)
        self.assertEqual(r_patch.data["review_status"], "Ditinjau")
        self.assertEqual(r_patch.data["admin_advice"], "Isolasi ternak")

        # suspend user ikut tercatat di ActivityLog
        self.client.post(f"/api/admin/users/{self.vet.id}/suspend/")
        r_logs = self.client.get("/api/admin/logs/")
        self.assertGreaterEqual(r_logs.data["count"], 2)
        types = {row["activity_type"] for row in r_logs.data["results"]}
        self.assertTrue({"scan_reviewed", "user_suspended"}.issubset(types))

    def test_region_alerts_stats_and_notifications(self):
        self.client.force_authenticate(self.admin)

        alerts = self.client.get("/api/admin/alerts/")
        self.assertEqual(alerts.status_code, 200)
        self.assertEqual(len(alerts.data), 1)
        self.assertEqual(alerts.data[0]["region"], "Sleman")
        self.assertEqual(alerts.data[0]["case_count"], 2)

        notify = self.client.post(
            "/api/admin/alerts/notify/", {"region": "Sleman", "disease_name": "PMK"}, format="json"
        )
        self.assertEqual(notify.status_code, 200)
        self.assertEqual(notify.data["sent_count"], 1)

        stats = self.client.get("/api/admin/stats/")
        self.assertEqual(stats.status_code, 200)
        self.assertEqual(stats.data["users_total"], 3)
        self.assertEqual(stats.data["scans_total"], 2)
        self.assertEqual(stats.data["scans_needs_review"], 1)
        self.assertEqual(stats.data["revenue_paid"], 50000.0)
        self.assertEqual(stats.data["commission_pending_disburse"], 40000.0)

        # peternak membaca notifikasi
        self.client.force_authenticate(self.peternak)
        notifs = self.client.get("/api/notifications/?is_read=false")
        self.assertEqual(notifs.data["count"], 1)
        nid = notifs.data["results"][0]["id"]

        r_read = self.client.post(f"/api/notifications/{nid}/read/")
        self.assertEqual(r_read.status_code, 200)
        self.assertTrue(r_read.data["is_read"])

        Notification.objects.create(user=self.peternak, title="Info", message="Test")
        r_all = self.client.post("/api/notifications/read-all/")
        self.assertEqual(r_all.data["updated"], 1)
        self.assertEqual(ActivityLog.objects.filter(activity_type="region_alert").count(), 1)
