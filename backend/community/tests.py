from rest_framework.test import APITestCase

from accounts.models import User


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
        self.assertEqual(self.client.get("/api/community/posts/").data["count"], 0)
        self.assertEqual(self.client.get("/api/community/archive/?tab=deleted").data["count"], 1)
