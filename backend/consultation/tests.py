import hashlib
from datetime import timedelta
from unittest.mock import patch

from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import User, VetProfile
from activity.models import Notification
from core.models import AppSettings
from livestock.models import Animal
from scanning.models import MedicalRecord, Scan

from .models import Consultation, Payment


def mk_user(role, email, **extra):
    return User.objects.create_user(
        email, "rahasia-123", username=email.split("@")[0], full_name=role, role=role, email_verified=True, **extra
    )


def midtrans_sig(order_id, status_code, gross_amount, server_key="test-key"):
    raw = f"{order_id}{status_code}{gross_amount}{server_key}"
    return hashlib.sha512(raw.encode()).hexdigest()


@override_settings(MIDTRANS_SERVER_KEY="test-key")
class ConsultationE2ETests(APITestCase):
    def setUp(self):
        self.peternak = mk_user("peternak", "andi@x.co")
        self.other = mk_user("peternak", "budi@x.co")
        self.admin = mk_user("admin", "admin@x.co")
        self.vet = mk_user("dokter", "sari@x.co")
        self.vet_profile = VetProfile.objects.create(user=self.vet, verification_status="verified", fee=50000)
        self.unverified_vet = mk_user("dokter", "baru@x.co")
        VetProfile.objects.create(user=self.unverified_vet, verification_status="pending")
        self.animal = Animal.objects.create(
            user=self.peternak, tag_id="SK-001", name_or_code="Sapi A", species="sapi_kerbau"
        )
        self.scan = Scan.objects.create(user=self.peternak, animal=self.animal)

    def test_end_to_end_consultation_payment_chat_disburse_review(self):
        self.client.force_authenticate(self.peternak)

        # tanpa animal ditolak (400)
        no_animal = self.client.post("/api/consultations/", {"vet": str(self.vet.id)}, format="json")
        self.assertEqual(no_animal.status_code, 400)

        # dokter belum terverifikasi ditolak
        bad_vet = self.client.post(
            "/api/consultations/", {"vet": str(self.unverified_vet.id), "animal": str(self.animal.id)}, format="json"
        )
        self.assertEqual(bad_vet.status_code, 400)

        # buat konsultasi dengan dokter terverifikasi, hewan spesifik, dan tautan scan
        r_create = self.client.post(
            "/api/consultations/",
            {"vet": str(self.vet.id), "animal": str(self.animal.id), "scan": str(self.scan.id), "notes": "Sapi demam"},
            format="json",
        )
        self.assertEqual(r_create.status_code, 201, r_create.data)
        self.assertEqual(r_create.data["animal_detail"]["tag_id"], "SK-001")
        cid = r_create.data["id"]
        order_id = r_create.data["payment"]["order_id"]
        self.assertEqual(float(r_create.data["payment"]["amount"]), 50000.0)
        self.assertEqual(float(r_create.data["payment"]["vet_commission"]), 40000.0)

        # minta QRIS (mock Midtrans charge)
        with patch("consultation.views.create_qris_charge", return_value="https://qris.test/qr.png"):
            r_pay = self.client.post(f"/api/consultations/{cid}/pay/")
        self.assertEqual(r_pay.status_code, 200)
        self.assertEqual(r_pay.data["qris_url"], "https://qris.test/qr.png")

        # dokter tidak bisa terima sebelum lunas
        self.client.force_authenticate(self.vet)
        self.assertEqual(self.client.post(f"/api/consultations/{cid}/accept/").status_code, 400)

        # webhook signature salah ditolak 403
        self.client.force_authenticate(None)
        bad_wh = self.client.post(
            "/api/payments/midtrans/webhook/",
            {"order_id": order_id, "status_code": "200", "gross_amount": "50000.00", "signature_key": "salah"},
            format="json",
        )
        self.assertEqual(bad_wh.status_code, 403)

        # webhook valid melunasi pembayaran
        sig = midtrans_sig(order_id, "200", "50000.00")
        ok_wh = self.client.post(
            "/api/payments/midtrans/webhook/",
            {
                "order_id": order_id,
                "status_code": "200",
                "gross_amount": "50000.00",
                "signature_key": sig,
                "transaction_status": "settlement",
            },
            format="json",
        )
        self.assertEqual(ok_wh.status_code, 200)

        # dokter terima -> berlangsung
        self.client.force_authenticate(self.vet)
        r_acc = self.client.post(f"/api/consultations/{cid}/accept/")
        self.assertEqual(r_acc.status_code, 200)
        self.assertEqual(r_acc.data["status"], "berlangsung")

        # chat & polling ?after=
        self.client.force_authenticate(self.peternak)
        m1 = self.client.post(f"/api/consultations/{cid}/messages/", {"message": "Halo dok"}, format="json")
        self.assertEqual(m1.status_code, 201)
        t1 = m1.data["sent_at"]

        self.client.force_authenticate(self.vet)
        m2 = self.client.post(f"/api/consultations/{cid}/messages/", {"message": "Halo pak"}, format="json")
        self.assertEqual(m2.status_code, 201)

        # pengguna lain ditolak akses chat
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(f"/api/consultations/{cid}/messages/").status_code, 404)

        self.client.force_authenticate(self.peternak)
        polled = self.client.get(f"/api/consultations/{cid}/messages/", {"after": t1})
        self.assertEqual(len(polled.data), 1)
        self.assertEqual(polled.data[0]["message"], "Halo pak")

        # selesaikan konsultasi -> MedicalRecord otomatis dibuat
        r_done = self.client.post(f"/api/consultations/{cid}/complete/")
        self.assertEqual(r_done.status_code, 200)
        self.assertEqual(r_done.data["status"], "selesai")
        self.assertTrue(MedicalRecord.objects.filter(consultation_id=cid, animal=self.animal).exists())

        # beri rating & cek daftar dokter
        r_rev = self.client.post(
            f"/api/consultations/{cid}/review/", {"rating": 5, "comment": "Sangat membantu"}, format="json"
        )
        self.assertEqual(r_rev.status_code, 201)
        self.assertEqual(self.client.post(f"/api/consultations/{cid}/review/", {"rating": 4}, format="json").status_code, 400)

        vets = self.client.get("/api/vets/").data["results"]
        self.assertEqual(vets[0]["rating"], 5.0)
        self.assertEqual(vets[0]["consultation_count"], 1)

        # admin cairkan komisi
        pid = r_create.data["payment"]["id"]
        self.client.force_authenticate(self.admin)
        r_disb = self.client.post(f"/api/payments/{pid}/disburse/")
        self.assertEqual(r_disb.status_code, 200)
        self.assertTrue(r_disb.data["is_disbursed"])

        # dokter yang menangani konsultasi boleh mengakses /api/animals/{id}/medical-records/
        self.client.force_authenticate(self.vet)
        self.assertEqual(
            len(self.client.get(f"/api/animals/{self.animal.id}/medical-records/").data["medical_records"]), 1
        )
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(f"/api/animals/{self.animal.id}/medical-records/").status_code, 403)

        # rekap pendapatan dokter & notifikasi otomatis
        self.client.force_authenticate(self.vet)
        r_earn = self.client.get("/api/vets/me/earnings/")
        self.assertEqual(r_earn.status_code, 200)
        self.assertEqual(r_earn.data["gross_total"], 50000.0)
        self.assertEqual(r_earn.data["net_commission"], 40000.0)
        self.assertEqual(r_earn.data["disbursed_total"], 40000.0)
        self.assertEqual(r_earn.data["pending_disbursement"], 0.0)
        self.assertEqual(len(r_earn.data["daily"]), 1)
        self.assertEqual(len(r_earn.data["history"]), 1)

        vet_notifs = set(Notification.objects.filter(user=self.vet).values_list("notif_type", flat=True))
        self.assertTrue({"consultation_new", "payment_paid", "payment_disbursed"}.issubset(vet_notifs))
        self.assertTrue(Notification.objects.filter(user=self.peternak, notif_type="payment_paid").exists())

    def test_payment_expiry_and_vet_reject_refund(self):
        self.client.force_authenticate(self.peternak)
        c1 = self.client.post(
            "/api/consultations/", {"vet": str(self.vet.id), "animal": str(self.animal.id)}, format="json"
        ).data
        Payment.objects.filter(order_id=c1["payment"]["order_id"]).update(
            expires_at=timezone.now() - timedelta(minutes=1)
        )
        self.assertEqual(self.client.post(f"/api/consultations/{c1['id']}/pay/").status_code, 400)
        self.assertEqual(Payment.objects.get(order_id=c1["payment"]["order_id"]).status, "expired")

        # konsultasi kedua: sudah bayar lalu ditolak dokter -> otomatis refunded
        c2 = self.client.post(
            "/api/consultations/", {"vet": str(self.vet.id), "animal": str(self.animal.id)}, format="json"
        ).data
        oid2 = c2["payment"]["order_id"]
        self.client.force_authenticate(None)
        self.client.post(
            "/api/payments/midtrans/webhook/",
            {
                "order_id": oid2,
                "status_code": "200",
                "gross_amount": "50000.00",
                "signature_key": midtrans_sig(oid2, "200", "50000.00"),
                "transaction_status": "settlement",
            },
            format="json",
        )
        self.client.force_authenticate(self.vet)
        r_rej = self.client.post(f"/api/consultations/{c2['id']}/reject/", {"reason": "Sedang di lapangan"}, format="json")
        self.assertEqual(r_rej.status_code, 200)
        self.assertEqual(r_rej.data["status"], "ditolak")
        self.assertEqual(r_rej.data["payment"]["status"], "refunded")

    def test_chat_auto_closes_after_session_minutes(self):
        self.client.force_authenticate(self.peternak)
        c = self.client.post(
            "/api/consultations/", {"vet": str(self.vet.id), "animal": str(self.animal.id)}, format="json"
        ).data
        oid = c["payment"]["order_id"]
        Payment.objects.filter(order_id=oid).update(status="paid", paid_at=timezone.now())
        Consultation.objects.filter(pk=c["id"]).update(
            status="berlangsung",
            started_at=timezone.now() - timedelta(minutes=AppSettings.load().session_minutes + 1),
        )
        r = self.client.post(f"/api/consultations/{c['id']}/messages/", {"message": "Telat"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(Consultation.objects.get(pk=c["id"]).status, "selesai")
