import os
import uuid

from django.conf import settings
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager
from django.core.files.storage import FileSystemStorage
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models.functions import Lower

from core.models import SPECIALIZATIONS


def avatar_path(instance, filename):
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "img"
    return f"avatars/{uuid.uuid4().hex}.{ext}"


class PrivateStorage(FileSystemStorage):
    """Dokumen sensitif: di luar MEDIA_ROOT, tidak punya URL publik (diunduh lewat endpoint admin)."""

    @property
    def base_location(self):
        return settings.PRIVATE_MEDIA_ROOT

    @property
    def location(self):
        return os.path.abspath(self.base_location)


def vet_doc_path(instance, filename):
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "bin"
    return f"vet_docs/{uuid.uuid4().hex}.{ext}"


class UserManager(BaseUserManager):
    def create_user(self, email, password=None, **extra):
        if not email:
            raise ValueError("email wajib diisi")
        if not extra.get("username"):
            raise ValueError("username wajib diisi")
        extra["username"] = extra["username"].lower()
        user = self.model(email=self.normalize_email(email).lower(), **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra):
        extra.setdefault("role", "admin")
        extra.setdefault("email_verified", True)
        user = self.create_user(email, password, **extra)
        user.is_superuser = True
        user.save(using=self._db)
        return user


class User(AbstractBaseUser):
    ROLES = [("peternak", "Peternak"), ("dokter", "Dokter"), ("admin", "Admin")]
    SCALES = [("kecil", "Kecil"), ("menengah", "Menengah"), ("besar", "Besar")]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    username = models.CharField(max_length=30)  # disimpan huruf kecil; unik via constraint Lower
    full_name = models.CharField(max_length=255)
    email = models.EmailField(max_length=255, unique=True)
    phone = models.CharField(max_length=20, blank=True)
    address = models.TextField(blank=True)
    bio = models.TextField(blank=True)
    avatar = models.ImageField(upload_to=avatar_path, blank=True)
    is_active = models.BooleanField(default=True)  # False = ditangguhkan admin
    email_verified = models.BooleanField(default=False)  # terpisah dari is_active agar suspend tidak terbuka via OTP
    role = models.CharField(max_length=20, choices=ROLES)
    farm_scale = models.CharField(max_length=20, choices=SCALES, blank=True)
    is_superuser = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    objects = UserManager()
    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["username", "full_name"]

    # akses admin Django; ponytail: tanpa PermissionsMixin, superuser = semua izin
    @property
    def is_staff(self):
        return self.is_superuser or self.role == "admin"

    def has_perm(self, perm, obj=None):
        return self.is_staff

    def has_module_perms(self, app_label):
        return self.is_staff

    class Meta:
        db_table = "users"
        constraints = [
            models.UniqueConstraint(Lower("email"), name="users_email_ci_unique"),
            models.UniqueConstraint(Lower("username"), name="users_username_ci_unique"),
            models.CheckConstraint(
                condition=models.Q(role__in=["peternak", "dokter", "admin"]),
                name="users_role_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(farm_scale__in=["kecil", "menengah", "besar", ""]),
                name="users_farm_scale_valid",
            ),
        ]

    def __str__(self):
        return self.email


class VetProfile(models.Model):
    STATUS = [
        ("pending", "Pending"),
        ("revision", "Revision"),
        ("verified", "Verified"),
        ("rejected", "Rejected"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="vet_profile")
    clinic = models.ForeignKey(
        "clinics.Clinic", null=True, blank=True, on_delete=models.SET_NULL, related_name="vets"
    )
    str_number = models.CharField(max_length=100, blank=True)  # Surat Tanda Registrasi
    sip_number = models.CharField(max_length=100, blank=True)  # Surat Izin Praktik
    city = models.CharField(max_length=100, blank=True)
    specialization = models.CharField(max_length=100, choices=SPECIALIZATIONS, blank=True)
    experience_years = models.PositiveSmallIntegerField(null=True, blank=True)
    is_online = models.BooleanField(default=False)
    fee = models.DecimalField(  # tarif konsultasi; kosong = pakai tarif global
        max_digits=10, decimal_places=0, null=True, blank=True, validators=[MinValueValidator(0)]
    )
    str_file = models.FileField(upload_to=vet_doc_path, storage=PrivateStorage(), blank=True)
    sip_file = models.FileField(upload_to=vet_doc_path, storage=PrivateStorage(), blank=True)
    diploma_file = models.FileField(upload_to=vet_doc_path, storage=PrivateStorage(), blank=True)
    verification_status = models.CharField(max_length=20, choices=STATUS, default="pending")
    rejection_reason = models.TextField(blank=True)
    revision_note = models.TextField(blank=True)
    submitted_at = models.DateTimeField(null=True, blank=True)  # None = berkas belum dikirim
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "vet_profiles"


class EmailOTP(models.Model):
    PURPOSE = [
        ("verify_email", "Verifikasi Email"),
        ("reset_password", "Reset Password"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="otps")
    purpose = models.CharField(max_length=20, choices=PURPOSE)
    code_hash = models.CharField(max_length=64)
    expires_at = models.DateTimeField()
    attempts = models.PositiveSmallIntegerField(default=0)
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "email_otps"
        indexes = [models.Index(fields=["user", "purpose", "-created_at"])]


class UserPreference(models.Model):
    LANGUAGES = [("id", "Indonesia"), ("en", "English")]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="preferences")
    notify_email = models.BooleanField(default=True)
    notify_push = models.BooleanField(default=True)
    profile_public = models.BooleanField(default=True)
    language = models.CharField(max_length=5, choices=LANGUAGES, default="id")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "user_preferences"
