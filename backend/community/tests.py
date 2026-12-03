from unittest.mock import patch

from rest_framework.test import APITestCase

from accounts.models import User
from core.models import AppSettings


def mk_user(role, email):
    return User.objects.create_user(
        email, "rahasia-123", username=email.split("@")[0], full_name=role, role=role, email_verified=True
    )


class CommunityTests(APITestCase):
    def setUp(self):
        self.u1 = mk_user("peternak", "andi@x.co")
        self.u2 = mk_user("dokter", "sari@x.co")
        self.client.force_authenticate(self.u1)

    def test_post_comment_like_save_soft_delete_and_archive(self):
        p = self.client.post(
            "/api/community/posts/", {"category": "Kesehatan", "content": "Tips pakan sapi"}, format="json"
        ).data
        pid = p["id"]

        # u2 komentar, like, dan save
        self.client.force_authenticate(self.u2)
        c = self.client.post(f"/api/community/posts/{pid}/comments/", {"content": "Bagus sekali"}, format="json")
        self.assertEqual(c.status_code, 201)
        self.assertEqual(c.data["author_role"], "dokter")

        # balasan komentar bertingkat (parent_id) & repost
        reply = self.client.post(
            f"/api/community/posts/{pid}/comments/",
            {"content": "Setuju dok", "parent_id": c.data["id"]},
            format="json",
        )
        self.assertEqual(reply.status_code, 201)
        self.assertEqual(str(reply.data["parent_id"]), c.data["id"])

        repost = self.client.post(f"/api/community/posts/{pid}/repost/", {"content": "Info penting"}, format="json")
        self.assertEqual(repost.status_code, 201)
        self.assertEqual(str(repost.data["repost_of"]), pid)

        self.assertTrue(self.client.post(f"/api/community/posts/{pid}/like/").data["liked"])
        self.assertTrue(self.client.post(f"/api/community/posts/{pid}/save/").data["saved"])

        # cek arsip u2
        for tab in ("liked", "commented", "saved"):
            r = self.client.get(f"/api/community/archive/?tab={tab}")
            self.assertEqual(r.data["count"], 1, tab)

        # u2 tidak boleh hapus post u1
        self.assertEqual(self.client.delete(f"/api/community/posts/{pid}/").status_code, 403)

        # u1 soft-delete -> hilang dari feed, muncul di arsip deleted
        self.client.force_authenticate(self.u1)
        self.assertEqual(self.client.delete(f"/api/community/posts/{pid}/").status_code, 204)
        self.assertEqual(self.client.get("/api/community/posts/").data["count"], 1)  # tersisa repost
        self.assertEqual(self.client.get("/api/community/archive/?tab=deleted").data["count"], 1)

    def test_ask_ai_with_quota_limit(self):
        AppSettings.objects.filter(pk=1).update(community_ai_quota=2)
        AppSettings.load()
        AppSettings.objects.filter(pk=1).update(community_ai_quota=2)

        pid = self.client.post(
            "/api/community/posts/", {"category": "Kesehatan", "content": "Sapi kurang nafsu makan"}, format="json"
        ).data["id"]

        with patch("community.views.ask_community_ai", return_value="Periksa suhu tubuh dan hubungi dokter hewan."):
            r1 = self.client.post(f"/api/community/posts/{pid}/ask-ai/", {"question": "Apa penyebabnya?"}, format="json")
            self.assertEqual(r1.status_code, 201)
            self.assertEqual(r1.data["ai_quota_used"], 1)
            self.assertEqual(r1.data["remaining_quota"], 1)

            r2 = self.client.post(f"/api/community/posts/{pid}/ask-ai/", {"question": "Perlu isolasi?"}, format="json")
            self.assertEqual(r2.status_code, 201)
            self.assertEqual(r2.data["remaining_quota"], 0)

            # kuota ke-3 ditolak
            r3 = self.client.post(f"/api/community/posts/{pid}/ask-ai/", {"question": "Lagi?"}, format="json")
            self.assertEqual(r3.status_code, 400)
