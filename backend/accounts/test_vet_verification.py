import shutil
import tempfile

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework.test import APITestCase

from .models import User, VetProfile

PRIVATE = tempfile.mkdtemp()
PDF = b"%PDF-1.4 contoh"


def f(name="a.pdf", data=PDF):
    return SimpleUploadedFile(name, data)


def mk(role, email):
    return User.objects.create_user(email, "x", full_name=role, role=role, username=email.split("@")[0])


def docs(**over):
    d = {"str_number": "STR-1", "sip_number": "SIP-1", "str_file": f(), "sip_file": f(),
         "diploma_file": f("d.png", b"\x89PNG\r\n")}
    d.update(over)
    return d


@override_settings(PRIVATE_MEDIA_ROOT=PRIVATE)
class VetVerificationTests(APITestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(PRIVATE, ignore_errors=True)

    def setUp(self):
        cache.clear()
        self.admin = mk("admin", "adm@x.co")
        self.vet = mk("dokter", "d@x.co")
        self.profile = VetProfile.objects.create(user=self.vet)
        self.url = "/api/vets/me/verification/"
        self.admin_url = f"/api/admin/vets/{self.profile.id}/"

    def submit(self, **over):
        self.client.force_authenticate(self.vet)
        return self.client.post(self.url, docs(**over), format="multipart")

    def as_admin(self):
        self.client.force_authenticate(self.admin)

    # --- dokter mengirim berkas
    def test_register_creates_empty_profile_not_in_queue(self):
        self.as_admin()
        self.assertEqual(self.client.get("/api/admin/vets/").data["count"], 0)
        self.assertEqual(self.client.get(self.admin_url).status_code, 404)

    def test_submit_puts_vet_in_queue(self):
        r = self.submit()
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["verification_status"], "pending")
        self.assertEqual(r.data["documents"], {"str": True, "sip": True, "diploma": True})
        self.assertIsNotNone(r.data["submitted_at"])
        self.as_admin()
        q = self.client.get("/api/admin/vets/", {"status": "pending"})
        self.assertEqual([v["email"] for v in q.data["results"]], ["d@x.co"])

    def test_submit_requires_complete_data_and_valid_files(self):
        self.client.force_authenticate(self.vet)
        r = self.client.post(self.url, {"str_number": "STR-1"}, format="multipart")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(set(r.data["errors"]), {"sip_number", "str_file", "sip_file", "diploma_file"})
        for bad in (f("a.exe"), f("a.pdf", b"bukan pdf"), f("a.pdf", PDF + b"0" * (5 * 1024 * 1024))):
            self.assertEqual(self.submit(str_file=bad).status_code, 400)
        self.profile.refresh_from_db()
        self.assertIsNone(self.profile.submitted_at)

    def test_only_dokter_submits_and_verified_cannot_change(self):
        self.client.force_authenticate(mk("peternak", "p@x.co"))
        self.assertEqual(self.client.post(self.url, docs(), format="multipart").status_code, 403)
        self.submit()
        self.as_admin()
        self.client.post(f"{self.admin_url}verify/")
        self.assertEqual(self.submit(str_number="STR-BARU").status_code, 400)

    # --- admin memutuskan
    def test_only_admin_can_access(self):
        self.submit()
        self.assertEqual(self.client.get("/api/admin/vets/").status_code, 403)  # masih sebagai dokter
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get("/api/admin/vets/").status_code, 401)
        self.client.force_authenticate(mk("peternak", "p@x.co"))
        for path in ("verify/", "reject/", "request-revision/"):
            self.assertEqual(self.client.post(f"{self.admin_url}{path}").status_code, 403)

    def test_verify_then_listed_for_peternak(self):
        self.submit()
        self.as_admin()
        r = self.client.post(f"{self.admin_url}verify/")
        self.assertEqual(r.data["verification_status"], "verified")
        self.client.force_authenticate(mk("peternak", "p@x.co"))
        self.assertEqual(self.client.get("/api/vets/").data["count"], 1)

    def test_reject_and_revision_need_text_and_valid_transition(self):
        self.submit()
        self.as_admin()
        for path in ("reject/", "request-revision/"):
            self.assertEqual(self.client.post(f"{self.admin_url}{path}", {}, format="json").status_code, 400)
        r = self.client.post(f"{self.admin_url}request-revision/", {"note": "SIP buram"}, format="json")
        self.assertEqual((r.data["verification_status"], r.data["revision_note"]), ("revision", "SIP buram"))
        self.assertEqual(self.client.post(f"{self.admin_url}verify/").status_code, 400)  # harus kirim ulang dulu
        r = self.client.post(f"{self.admin_url}reject/", {"reason": "Izin palsu"}, format="json")
        self.assertEqual((r.data["verification_status"], r.data["rejection_reason"]), ("rejected", "Izin palsu"))
        self.assertEqual(self.client.post(f"{self.admin_url}reject/", {"reason": "x"}, format="json").status_code, 400)

    def test_resubmit_after_revision_replaces_file_and_clears_note(self):
        self.submit()
        self.as_admin()
        self.client.post(f"{self.admin_url}request-revision/", {"note": "SIP buram"}, format="json")
        old = VetProfile.objects.get(pk=self.profile.pk).sip_file.name
        self.client.force_authenticate(self.vet)
        r = self.client.post(self.url, {"sip_file": f("baru.pdf")}, format="multipart")  # hanya berkas yang diganti
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data["verification_status"], r.data["revision_note"]), ("pending", ""))
        new = VetProfile.objects.get(pk=self.profile.pk).sip_file
        self.assertNotEqual(new.name, old)
        self.assertFalse(new.storage.exists(old))

    # --- dokumen privat
    def test_documents_download_is_admin_only_and_private(self):
        self.submit()
        self.as_admin()
        r = self.client.get(f"{self.admin_url}documents/sip/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(b"".join(r.streaming_content), PDF)
        self.assertIn("attachment", r["Content-Disposition"])
        self.assertEqual(self.client.get(f"{self.admin_url}documents/ktp/").status_code, 404)
        self.client.force_authenticate(self.vet)
        self.assertEqual(self.client.get(f"{self.admin_url}documents/sip/").status_code, 403)
        own = self.client.get(self.url).data  # dokter hanya melihat status berkas, tanpa URL
        self.assertEqual(own["documents"]["sip"], True)
        self.assertNotIn("sip_file", own)

    # --- profil dokter
    def test_vet_profile_fields_via_me(self):
        self.client.force_authenticate(self.vet)
        r = self.client.patch("/api/users/me/", {"city": "Sleman", "experience_years": 7, "fee": 40000,
                                                  "specialization": "ruminansia", "is_online": True}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        vp = r.data["vet_profile"]
        self.assertEqual((vp["city"], vp["experience_years"], vp["fee"], vp["is_online"]), ("Sleman", 7, 40000, True))
        self.assertEqual(self.client.patch("/api/users/me/", {"fee": -1}, format="json").status_code, 400)
        self.client.force_authenticate(mk("peternak", "p@x.co"))
        self.assertEqual(self.client.patch("/api/users/me/", {"fee": 1000}, format="json").status_code, 400)

    def test_vet_cannot_self_verify(self):
        self.client.force_authenticate(self.vet)
        r = self.client.patch("/api/users/me/", {"verification_status": "verified"}, format="json")
        self.assertEqual(r.data["vet_profile"]["verification_status"], "pending")
