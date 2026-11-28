from types import SimpleNamespace

from django.contrib.auth.models import AnonymousUser
from django.test import TestCase
from rest_framework.test import APIRequestFactory

from .models import User, VetProfile
from .permissions import IsAdmin, IsDokter, IsOwner, IsPeternak, IsVerifiedVet


def mk(role, email=None):
    email = email or f"{role}@example.com"
    return User.objects.create_user(email, "x", full_name=role, role=role, username=email.split("@")[0])


def allowed(perm, user):
    req = APIRequestFactory().get("/")
    req.user = user
    return perm().has_permission(req, None)


class PermissionTests(TestCase):
    def test_role_matrix(self):
        users = {r: mk(r) for r in ("peternak", "dokter", "admin")}
        users["anon"] = AnonymousUser()
        perms = {"peternak": IsPeternak, "dokter": IsDokter, "admin": IsAdmin}
        for role, perm in perms.items():
            for who, user in users.items():
                self.assertEqual(allowed(perm, user), who == role, (role, who))

    def test_verified_vet_requires_verified_status(self):
        vet = mk("dokter")
        self.assertFalse(allowed(IsVerifiedVet, vet))  # tanpa profil
        profile = VetProfile.objects.create(user=vet, license_number="V1")
        for status, ok in [("pending", False), ("rejected", False), ("verified", True)]:
            profile.verification_status = status
            profile.save()
            self.assertEqual(allowed(IsVerifiedVet, vet), ok, status)
        self.assertFalse(allowed(IsVerifiedVet, mk("peternak")))

    def test_is_owner(self):
        a, b = mk("peternak", "a@example.com"), mk("peternak", "b@example.com")
        req = SimpleNamespace(user=a)
        self.assertTrue(IsOwner().has_object_permission(req, None, SimpleNamespace(user_id=a.id)))
        self.assertFalse(IsOwner().has_object_permission(req, None, SimpleNamespace(user_id=b.id)))
