from django.core.cache import cache
from rest_framework import generics
from rest_framework.permissions import AllowAny
from rest_framework.test import APIRequestFactory, APITestCase

from .models import User
from .serializers import UserSerializer


class UserList(generics.ListAPIView):
    queryset = User.objects.order_by("email")
    serializer_class = UserSerializer
    permission_classes = [AllowAny]
    filterset_fields = ["role"]
    ordering_fields = ["full_name"]


class FoundationTests(APITestCase):
    def setUp(self):
        cache.clear()

    def test_pagination_filter_ordering(self):
        for i in range(25):
            User.objects.create_user(f"u{i}@x.co", "x", full_name=f"n{i:02}", role="peternak", username=f"user{i}")
        User.objects.create_user("d@x.co", "x", full_name="d", role="dokter", username="dokter")
        get = lambda q: UserList.as_view()(APIRequestFactory().get("/", q)).data
        page = get({})
        self.assertEqual((page["count"], len(page["results"])), (26, 20))
        self.assertEqual(get({"role": "dokter"})["count"], 1)
        self.assertEqual(get({"ordering": "-full_name"})["results"][0]["full_name"], "n24")

    def test_error_format_is_uniform(self):
        v = self.client.post("/api/auth/register/", {}, format="json")
        self.assertEqual(v.status_code, 400)
        self.assertEqual(v.data["detail"], "Data tidak valid.")
        self.assertIn("email", v.data["errors"])
        u = self.client.get("/api/users/me/")
        self.assertEqual(u.status_code, 401)
        self.assertEqual(set(u.data), {"detail", "errors"})
        self.assertIsNone(u.data["errors"])
