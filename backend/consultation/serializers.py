import uuid
from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from accounts.models import User
from activity.models import notify
from core.models import AppSettings
from livestock.models import Animal
from scanning.models import Scan

from .models import ChatMessage, Consultation, Payment, VetReview


class PaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payment
        fields = [
            "id",
            "order_id",
            "amount",
            "vet_commission",
            "status",
            "qris_url",
            "expires_at",
            "paid_at",
            "is_disbursed",
            "disbursed_at",
        ]
        read_only_fields = fields


class AnimalBriefSerializer(serializers.ModelSerializer):
    class Meta:
        model = Animal
        fields = ["id", "tag_id", "species", "name_or_code", "breed", "age_group", "history"]


class ConsultationSerializer(serializers.ModelSerializer):
    payment = serializers.SerializerMethodField()
    user_name = serializers.CharField(source="user.full_name", read_only=True)
    vet_name = serializers.CharField(source="vet.full_name", read_only=True)
    animal_detail = AnimalBriefSerializer(source="animal", read_only=True)

    class Meta:
        model = Consultation
        fields = [
            "id",
            "user",
            "user_name",
            "vet",
            "vet_name",
            "animal",
            "animal_detail",
            "scan",
            "notes",
            "rejection_reason",
            "status",
            "created_at",
            "started_at",
            "ended_at",
            "payment",
        ]
        read_only_fields = fields

    def get_payment(self, obj) -> dict | None:
        p = obj.payments.order_by("-created_at").first()
        return PaymentSerializer(p).data if p else None


class ConsultationCreateSerializer(serializers.Serializer):
    vet = serializers.UUIDField()
    animal = serializers.UUIDField()
    scan = serializers.UUIDField(required=False, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True, max_length=1000, default="")

    def validate_vet(self, value):
        vet = User.objects.filter(pk=value, role="dokter", is_active=True).select_related("vet_profile").first()
        if not vet or not hasattr(vet, "vet_profile") or vet.vet_profile.verification_status != "verified":
            raise serializers.ValidationError("Dokter tidak ditemukan atau belum terverifikasi.")
        return vet

    def validate_animal(self, value):
        animal = Animal.objects.filter(pk=value, user=self.context["request"].user).first()
        if not animal:
            raise serializers.ValidationError("Ternak tidak ditemukan.")
        return animal

    def validate_scan(self, value):
        if value is None:
            return None
        scan = Scan.objects.filter(pk=value, user=self.context["request"].user).first()
        if not scan:
            raise serializers.ValidationError("Hasil scan tidak ditemukan.")
        return scan

    @transaction.atomic
    def create(self, validated):
        user = self.context["request"].user
        vet = validated["vet"]
        app = AppSettings.load()
        raw_fee = vet.vet_profile.fee
        amount = Decimal(raw_fee if raw_fee is not None else app.tarif)
        commission = (amount * Decimal(app.vet_commission_percent) / Decimal(100)).quantize(Decimal("0.01"))

        consultation = Consultation.objects.create(
            user=user,
            vet=vet,
            animal=validated["animal"],
            scan=validated.get("scan"),
            notes=validated.get("notes", ""),
        )
        Payment.objects.create(
            consultation=consultation,
            order_id=f"AMX-{uuid.uuid4().hex[:12].upper()}",
            amount=amount,
            vet_commission=commission,
            expires_at=timezone.now() + timedelta(minutes=app.payment_minutes),
        )
        notify(
            vet,
            "Konsultasi Baru",
            f"Permintaan konsultasi baru dari {user.full_name} untuk {consultation.animal.name_or_code}.",
            "consultation_new",
        )
        return consultation


class RejectConsultationSerializer(serializers.Serializer):
    reason = serializers.CharField(required=False, allow_blank=True, max_length=1000, default="")


class ChatMessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.CharField(source="sender.full_name", read_only=True)

    class Meta:
        model = ChatMessage
        fields = ["id", "sender", "sender_name", "message", "sent_at"]
        read_only_fields = ["id", "sender", "sender_name", "sent_at"]


class VetReviewSerializer(serializers.ModelSerializer):
    class Meta:
        model = VetReview
        fields = ["id", "rating", "comment", "created_at"]
        read_only_fields = ["id", "created_at"]
