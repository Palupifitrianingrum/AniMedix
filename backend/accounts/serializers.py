from django.contrib.auth.password_validation import validate_password
from django.core.validators import RegexValidator
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import APIException
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from clinics.models import Clinic
from core.models import SPECIALIZATIONS

from .models import User, UserPreference, VetProfile
from .otp import issue_otp

username_validator = RegexValidator(
    r"^[A-Za-z0-9_]{3,30}$", "Username 3-30 karakter: huruf, angka, atau underscore."
)
MAX_AVATAR_BYTES = 2 * 1024 * 1024

phone_validator = RegexValidator(
    r"^(\+62|62|0)8[1-9][0-9]{6,11}$", "Nomor telepon tidak valid. Contoh: 081234567890."
)


VET_FIELDS = ("specialization", "city", "experience_years", "fee", "is_online")
DOC_KINDS = ("str", "sip", "diploma")
MAX_DOC_BYTES = 5 * 1024 * 1024
DOC_MAGIC = {"pdf": (b"%PDF",), "jpg": (b"\xff\xd8\xff",), "jpeg": (b"\xff\xd8\xff",), "png": (b"\x89PNG",)}


def fee_field():
    return serializers.DecimalField(max_digits=10, decimal_places=0, min_value=0, coerce_to_string=False,
                                    required=False, allow_null=True)


def documents(profile):
    return {k: bool(getattr(profile, f"{k}_file")) for k in DOC_KINDS}


class VetProfileSerializer(serializers.ModelSerializer):
    """Profil dokter milik sendiri (di dalam respons user)."""

    fee = fee_field()
    documents = serializers.SerializerMethodField()

    class Meta:
        model = VetProfile
        fields = ["str_number", "sip_number", "city", "specialization", "experience_years", "fee", "is_online",
                  "verification_status", "rejection_reason", "revision_note", "submitted_at",
                  "documents", "clinic"]
        read_only_fields = fields

    def get_documents(self, obj) -> dict[str, bool]:
        return documents(obj)


class UserSerializer(serializers.ModelSerializer):
    vet_profile = VetProfileSerializer(read_only=True)
    animals_count = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "username", "full_name", "email", "phone", "address", "bio", "avatar",
                  "role", "farm_scale", "is_active", "email_verified", "animals_count", "created_at", "vet_profile"]
        read_only_fields = fields

    def get_animals_count(self, obj) -> int:
        return obj.animals_count if hasattr(obj, "animals_count") else obj.animals.count()

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if instance.role != "dokter":
            data.pop("vet_profile")
        return data


class RegisterSerializer(serializers.ModelSerializer):
    username = serializers.CharField(validators=[username_validator])
    password = serializers.CharField(write_only=True, style={"input_type": "password"})
    phone = serializers.CharField(required=False, allow_blank=True, validators=[phone_validator])

    class Meta:
        model = User
        fields = ["username", "full_name", "email", "password", "phone", "role", "farm_scale"]
        extra_kwargs = {
            "role": {"choices": [("peternak", "Peternak"), ("dokter", "Dokter")]},
            # unique email dicek manual di validate_email agar akun belum terverifikasi bisa ditimpa
            "email": {"validators": []},
        }

    def validate_username(self, value):
        value = value.lower()
        email = (self.initial_data.get("email") or "").strip().lower()
        qs = User.objects.filter(username__iexact=value)
        if email:
            qs = qs.exclude(email__iexact=email, email_verified=False)
        if qs.exists():
            raise serializers.ValidationError("Username sudah dipakai.")
        return value

    def validate_email(self, value):
        value = value.lower()
        if User.objects.filter(email__iexact=value, email_verified=True).exists():
            raise serializers.ValidationError("Email sudah terdaftar.")
        return value

    def validate(self, attrs):
        # divalidasi bersama data lain agar kemiripan dengan email/nama ikut dicek
        validate_password(
            attrs["password"],
            User(username=attrs["username"], email=attrs["email"], full_name=attrs["full_name"]),
        )
        if attrs["role"] == "dokter" and attrs.get("farm_scale"):
            raise serializers.ValidationError({"farm_scale": "Hanya untuk peternak."})
        return attrs

    @transaction.atomic
    def create(self, validated):
        existing = User.objects.filter(email__iexact=validated["email"], email_verified=False).first()
        password = validated.pop("password")
        if existing:
            # timpa akun yang belum terverifikasi agar pemilik asli email tetap bisa mendaftar
            for k, v in validated.items():
                setattr(existing, k, v)
            existing.set_password(password)
            existing.save()
            user = existing
            if user.role == "dokter":
                VetProfile.objects.get_or_create(user=user)
            else:
                VetProfile.objects.filter(user=user).delete()
        else:
            user = User.objects.create_user(password=password, **validated)
            if user.role == "dokter":
                VetProfile.objects.create(user=user)  # nomor izin diisi nanti di tahap verifikasi
        issue_otp(user, "verify_email")
        return user


class ProfileUpdateSerializer(serializers.ModelSerializer):
    phone = serializers.CharField(required=False, allow_blank=True, validators=[phone_validator])
    specialization = serializers.ChoiceField(choices=SPECIALIZATIONS, required=False, allow_blank=True)
    city = serializers.CharField(required=False, allow_blank=True, max_length=100)
    experience_years = serializers.IntegerField(required=False, min_value=0, max_value=80)
    fee = fee_field()
    is_online = serializers.BooleanField(required=False)

    class Meta:
        model = User
        fields = ["full_name", "phone", "address", "bio", "avatar", "farm_scale", *VET_FIELDS]
        extra_kwargs = {"avatar": {"allow_null": True}}

    def validate_avatar(self, f):
        if f and f.size > MAX_AVATAR_BYTES:
            raise serializers.ValidationError("Ukuran foto maksimal 2 MB.")
        return f

    def validate(self, attrs):
        role = self.instance.role
        if "farm_scale" in attrs and role != "peternak":
            raise serializers.ValidationError({"farm_scale": "Hanya untuk peternak."})
        for f in VET_FIELDS:
            if f in attrs and role != "dokter":
                raise serializers.ValidationError({f: "Hanya untuk dokter."})
        return attrs

    @transaction.atomic
    def update(self, instance, validated):
        vet = {f: validated.pop(f) for f in VET_FIELDS if f in validated}
        if vet:
            profile = instance.vet_profile  # lewat instance agar cache relasi ikut segar
            for k, v in vet.items():
                setattr(profile, k, v)
            profile.save(update_fields=list(vet))
        return super().update(instance, validated)


class EmailNotVerified(APIException):
    status_code = 403
    default_code = "email_not_verified"
    default_detail = "Email belum diverifikasi."


class LoginSerializer(TokenObtainPairSerializer):
    """Login dengan `login` = email atau username. Pesan gagal sama untuk semua sebab."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields.pop("email")
        self.fields["login"] = serializers.CharField(write_only=True)

    def validate(self, attrs):
        login = attrs.pop("login").strip().lower()
        user = User.objects.filter(**{"email" if "@" in login else "username": login}).first()
        attrs["email"] = user.email if user else login  # tak ketemu -> authenticate gagal, pesan sama
        data = super().validate(attrs)
        if not self.user.email_verified:
            raise EmailNotVerified()
        data["user"] = UserSerializer(self.user, context=self.context).data
        return data


class VerifyEmailSerializer(serializers.Serializer):
    email = serializers.EmailField()
    code = serializers.CharField(min_length=6, max_length=6)


class ResendOTPSerializer(serializers.Serializer):
    email = serializers.EmailField()


class ForgotPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField()


class ResetPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField()
    code = serializers.CharField(min_length=6, max_length=6)
    new_password = serializers.CharField(write_only=True, style={"input_type": "password"})


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True)

    def validate_current_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Password saat ini salah.")
        return value

    def validate(self, attrs):
        validate_password(attrs["new_password"], self.context["request"].user)
        return attrs


class VetVerificationSerializer(serializers.ModelSerializer):
    """Pengiriman berkas verifikasi. Parsial boleh, tapi setelah digabung semua isian wajib lengkap."""

    REQUIRED = ("str_number", "sip_number", "str_file", "sip_file", "diploma_file")

    class Meta:
        model = VetProfile
        fields = ["str_number", "sip_number", "str_file", "sip_file", "diploma_file"]
        extra_kwargs = {f: {"required": False} for f in fields}

    def _check_file(self, f):
        ext = f.name.rsplit(".", 1)[-1].lower() if "." in f.name else ""
        if ext not in DOC_MAGIC:
            raise serializers.ValidationError("Format harus PDF, JPG, atau PNG.")
        if f.size > MAX_DOC_BYTES:
            raise serializers.ValidationError("Ukuran berkas maksimal 5 MB.")
        head = f.read(8)
        f.seek(0)
        if not head.startswith(DOC_MAGIC[ext]):
            raise serializers.ValidationError("Isi berkas tidak sesuai formatnya.")
        return f

    validate_str_file = validate_sip_file = validate_diploma_file = lambda self, f: self._check_file(f)

    def validate(self, attrs):
        missing = {f: "Wajib diisi." for f in self.REQUIRED if not (attrs.get(f) or getattr(self.instance, f))}
        if missing:
            raise serializers.ValidationError(missing)
        return attrs

    def update(self, instance, validated):
        for f in ("str_file", "sip_file", "diploma_file"):
            if f in validated and getattr(instance, f):
                getattr(instance, f).delete(save=False)  # buang berkas lama yang diganti
        instance.verification_status = "pending"
        instance.submitted_at = timezone.now()
        instance.rejection_reason = instance.revision_note = ""
        return super().update(instance, validated)


class AdminVetSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    phone = serializers.CharField(source="user.phone", read_only=True)
    fee = fee_field()
    documents = serializers.SerializerMethodField()

    class Meta:
        model = VetProfile
        fields = ["id", "full_name", "email", "phone", "str_number", "sip_number", "city",
                  "specialization", "experience_years", "fee", "verification_status",
                  "rejection_reason", "revision_note", "submitted_at", "documents", "created_at"]
        read_only_fields = fields

    def get_documents(self, obj) -> dict[str, bool]:
        return documents(obj)


class ClinicBriefSerializer(serializers.ModelSerializer):
    class Meta:
        model = Clinic
        fields = ["id", "name", "address", "latitude", "longitude"]


class VetListSerializer(serializers.ModelSerializer):
    """Profil publik dokter untuk peternak; `id` = id User (dipakai saat membuat konsultasi)."""
    id = serializers.UUIDField(source="user_id", read_only=True)
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    fee = serializers.SerializerMethodField(help_text="Tarif dokter; kalau kosong memakai tarif global.")
    clinic = ClinicBriefSerializer(read_only=True)
    rating = serializers.SerializerMethodField()
    consultation_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = VetProfile
        fields = [
            "id",
            "full_name",
            "specialization",
            "city",
            "experience_years",
            "fee",
            "is_online",
            "clinic",
            "rating",
            "consultation_count",
        ]
        read_only_fields = fields

    def get_fee(self, obj) -> int:
        return int(obj.fee) if obj.fee is not None else self.context["default_fee"]

    def get_rating(self, obj) -> float:
        val = getattr(obj, "avg_rating", None)
        return round(float(val), 1) if val is not None else 0.0


# --- bentuk respons (dipakai untuk dokumentasi OpenAPI)
class DetailSerializer(serializers.Serializer):
    detail = serializers.CharField()


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class UserActiveSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    is_active = serializers.BooleanField()


class AuthResponseSerializer(serializers.Serializer):
    access = serializers.CharField()
    refresh = serializers.CharField()
    user = UserSerializer()


class RegisterResponseSerializer(serializers.Serializer):
    detail = serializers.CharField()
    user = UserSerializer()


class UserPreferenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserPreference
        fields = ["notify_email", "notify_push", "profile_public", "language", "updated_at"]
        read_only_fields = ["updated_at"]
