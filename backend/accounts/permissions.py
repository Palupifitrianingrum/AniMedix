from rest_framework.permissions import BasePermission

from .models import VetProfile


def has_role(role):
    class HasRole(BasePermission):
        def has_permission(self, request, view):
            u = request.user
            return bool(u and u.is_authenticated and u.role == role)

    HasRole.__name__ = f"Is{role.capitalize()}"
    return HasRole


IsPeternak = has_role("peternak")
IsDokter = has_role("dokter")
IsAdmin = has_role("admin")


class IsVerifiedVet(IsDokter):
    def has_permission(self, request, view):
        return super().has_permission(request, view) and VetProfile.objects.filter(
            user=request.user, verification_status="verified"
        ).exists()


class IsOwner(BasePermission):
    """Objek harus punya field `user` (FK ke User) yang sama dengan pengguna."""

    def has_object_permission(self, request, view, obj):
        return obj.user_id == request.user.id
