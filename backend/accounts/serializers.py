from django.contrib.auth.password_validation import validate_password
from django.core.validators import RegexValidator
from django.db import transaction
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import User, VetProfile

phone_validator = RegexValidator(
    r"^(\+62|62|0)8[1-9][0-9]{6,11}$", "Nomor telepon tidak valid. Contoh: 081234567890."
)


VET_FIELDS = ("specialization", "verification_document_url")


class VetProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = VetProfile
        fields = ["license_number", "specialization", "verification_status", "verification_document_url", "clinic"]
        read_only_fields = ["verification_status", "clinic"]


class UserSerializer(serializers.ModelSerializer):
    vet_profile = VetProfileSerializer(read_only=True)

    class Meta:
        model = User
        fields = ["id", "full_name", "email", "phone", "role", "farm_scale", "created_at", "vet_profile"]
        read_only_fields = fields

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if instance.role != "dokter":
            data.pop("vet_profile")
        return data


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, style={"input_type": "password"})
    phone = serializers.CharField(required=False, allow_blank=True, validators=[phone_validator])
    license_number = serializers.CharField(required=False, max_length=100, write_only=True)
    specialization = serializers.CharField(required=False, allow_blank=True, max_length=100, write_only=True)

    class Meta:
        model = User
        fields = [
            "full_name", "email", "password", "phone", "role", "farm_scale",
            "license_number", "specialization",
        ]
        extra_kwargs = {"role": {"choices": [("peternak", "Peternak"), ("dokter", "Dokter")]}}

    def validate_email(self, value):
        value = value.lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("Email sudah terdaftar.")
        return value

    def validate(self, attrs):
        # divalidasi bersama data lain agar kemiripan dengan email/nama ikut dicek
        validate_password(attrs["password"], User(email=attrs["email"], full_name=attrs["full_name"]))
        if attrs["role"] == "dokter":
            if not attrs.get("license_number"):
                raise serializers.ValidationError({"license_number": "Nomor izin wajib untuk dokter."})
            if attrs.get("farm_scale"):
                raise serializers.ValidationError({"farm_scale": "Hanya untuk peternak."})
        else:
            for f in ("license_number", "specialization"):
                if attrs.get(f):
                    raise serializers.ValidationError({f: "Hanya untuk dokter."})
        return attrs

    @transaction.atomic
    def create(self, validated):
        vet = {f: validated.pop(f, "") for f in ("license_number", "specialization")}
        user = User.objects.create_user(**validated)
        if user.role == "dokter":
            VetProfile.objects.create(user=user, **vet)
        return user


class ProfileUpdateSerializer(serializers.ModelSerializer):
    phone = serializers.CharField(required=False, allow_blank=True, validators=[phone_validator])
    specialization = serializers.CharField(required=False, allow_blank=True, max_length=100)
    verification_document_url = serializers.URLField(required=False, allow_blank=True)

    class Meta:
        model = User
        fields = ["full_name", "phone", "farm_scale", "specialization", "verification_document_url"]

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


class LoginSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        attrs["email"] = attrs["email"].lower()
        data = super().validate(attrs)
        data["user"] = UserSerializer(self.user).data
        return data


class AdminVetSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)

    class Meta:
        model = VetProfile
        fields = ["id", "full_name", "email", "license_number", "specialization",
                  "verification_status", "verification_document_url", "clinic", "created_at"]
        read_only_fields = fields


class VetListSerializer(serializers.ModelSerializer):
    """Profil publik dokter untuk peternak; `id` = id User (dipakai saat membuat konsultasi)."""
    id = serializers.UUIDField(source="user_id", read_only=True)
    full_name = serializers.CharField(source="user.full_name", read_only=True)

    class Meta:
        model = VetProfile
        fields = ["id", "full_name", "specialization", "clinic"]
        read_only_fields = fields
