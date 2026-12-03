from rest_framework import serializers

from consultation.models import Payment
from scanning.models import Scan

from .models import ActivityLog, Notification


class AdminTransactionSerializer(serializers.ModelSerializer):
    consultation_id = serializers.UUIDField(source="consultation.id", read_only=True)
    consultation_status = serializers.CharField(source="consultation.status", read_only=True)
    user_name = serializers.CharField(source="consultation.user.full_name", read_only=True)
    farmer_name = serializers.CharField(source="consultation.user.full_name", read_only=True)
    vet_name = serializers.CharField(source="consultation.vet.full_name", read_only=True)
    notes = serializers.CharField(source="consultation.notes", read_only=True)

    class Meta:
        model = Payment
        fields = [
            "id",
            "consultation_id",
            "consultation_status",
            "order_id",
            "user_name",
            "farmer_name",
            "vet_name",
            "notes",
            "amount",
            "vet_commission",
            "status",
            "is_disbursed",
            "paid_at",
            "disbursed_at",
            "created_at",
        ]
        read_only_fields = fields


class AdminScanSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source="user.full_name", read_only=True)
    owner_name = serializers.CharField(source="user.full_name", read_only=True)
    animal_tag = serializers.CharField(source="animal.tag_id", read_only=True)
    species = serializers.CharField(source="animal.species", read_only=True)
    disease_name = serializers.SerializerMethodField()

    class Meta:
        model = Scan
        fields = [
            "id",
            "user",
            "user_name",
            "owner_name",
            "animal",
            "animal_tag",
            "species",
            "disease_name",
            "image_url",
            "needs_review",
            "review_status",
            "admin_advice",
            "region",
            "scanned_at",
        ]
        read_only_fields = [
            "id",
            "user",
            "user_name",
            "owner_name",
            "animal",
            "animal_tag",
            "species",
            "disease_name",
            "image_url",
            "scanned_at",
        ]

    def get_disease_name(self, obj) -> str | None:
        res = obj.results.order_by("-created_at").first()
        if not res:
            return None
        return res.disease.name if res.disease else res.ai_analysis.get("disease_name")


class AdminScanUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Scan
        fields = ["review_status", "admin_advice", "needs_review"]


class ActivityLogSerializer(serializers.ModelSerializer):
    user_email = serializers.EmailField(source="user.email", read_only=True, default=None)

    class Meta:
        model = ActivityLog
        fields = ["id", "user", "user_email", "activity_type", "role", "text", "reference_id", "created_at"]
        read_only_fields = fields


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ["id", "title", "message", "notif_type", "is_read", "created_at"]
        read_only_fields = fields


class RegionAlertNotifySerializer(serializers.Serializer):
    region = serializers.CharField(max_length=100)
    disease_name = serializers.CharField(max_length=100)
    message = serializers.CharField(required=False, allow_blank=True, max_length=1000, default="")
