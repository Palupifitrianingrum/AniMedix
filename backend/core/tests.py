from rest_framework.test import APITestCase

from accounts.models import User

from .models import AppSettings


def mk(role):
    return User.objects.create_user(f"{role}@x.co", "x", full_name=role, role=role, username=role)


class SettingsTests(APITestCase):
    def test_public_settings_hide_admin_only_fields(self):
        self.assertEqual(self.client.get("/api/settings/").status_code, 401)
        self.client.force_authenticate(mk("peternak"))
        r = self.client.get("/api/settings/")
        self.assertEqual(r.data, {"tarif": 35000, "session_minutes": 30, "payment_minutes": 15})
        self.assertEqual(AppSettings.objects.count(), 1)  # dibuat saat pertama dibaca

    def test_admin_reads_and_updates(self):
        self.client.force_authenticate(mk("admin"))
        self.assertEqual(self.client.get("/api/admin/settings/").data["vet_commission_percent"], 80)
        r = self.client.patch("/api/admin/settings/", {"tarif": 40000, "ai_min_confidence": 85}, format="json")
        self.assertEqual((r.data["tarif"], r.data["ai_min_confidence"]), (40000, 85))
        self.client.force_authenticate(mk("dokter"))
        self.assertEqual(self.client.get("/api/settings/").data["tarif"], 40000)

    def test_only_admin_can_change(self):
        for role in ("peternak", "dokter"):
            self.client.force_authenticate(User.objects.filter(role=role).first() or mk(role))
            self.assertEqual(self.client.get("/api/admin/settings/").status_code, 403)
            self.assertEqual(self.client.patch("/api/admin/settings/", {"tarif": 1}, format="json").status_code, 403)
        self.assertEqual(AppSettings.load().tarif, 35000)

    def test_rejects_out_of_range_values(self):
        self.client.force_authenticate(mk("admin"))
        for body in ({"vet_commission_percent": 101}, {"session_minutes": 1}, {"payment_minutes": 0},
                     {"ai_min_confidence": 101}, {"ai_region_alert_threshold": 0}, {"tarif": -5}):
            r = self.client.patch("/api/admin/settings/", body, format="json")
            self.assertEqual(r.status_code, 400, body)
        self.assertEqual(AppSettings.load().session_minutes, 30)

    def test_singleton_enforced_by_db(self):
        from django.db import IntegrityError, transaction

        AppSettings.load()
        with self.assertRaises(IntegrityError), transaction.atomic():
            AppSettings.objects.create(pk=2)
