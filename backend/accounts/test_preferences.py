from rest_framework.test import APITestCase

from accounts.models import User


class UserPreferenceTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            "andi@x.co", "rahasia-123", username="andi", full_name="Andi", role="peternak", email_verified=True
        )
        self.client.force_authenticate(self.user)

    def test_get_and_patch_preferences(self):
        r1 = self.client.get("/api/users/me/preferences/")
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r1.data["language"], "id")
        self.assertTrue(r1.data["notify_email"])

        r2 = self.client.patch(
            "/api/users/me/preferences/", {"notify_email": False, "language": "en"}, format="json"
        )
        self.assertEqual(r2.status_code, 200)
        self.assertFalse(r2.data["notify_email"])
        self.assertEqual(r2.data["language"], "en")
