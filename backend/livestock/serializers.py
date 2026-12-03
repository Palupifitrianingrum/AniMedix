from django.db import transaction
from rest_framework import serializers

from .models import Animal, generate_animal_tag

MAX_PHOTO_BYTES = 5 * 1024 * 1024


class AnimalSerializer(serializers.ModelSerializer):
    latest_status = serializers.SerializerMethodField()

    class Meta:
        model = Animal
        fields = [
            "id",
            "tag_id",
            "name_or_code",
            "species",
            "breed",
            "age_group",
            "weight",
            "history",
            "photo",
            "latest_status",
            "created_at",
        ]
        read_only_fields = ["id", "latest_status", "created_at"]
        extra_kwargs = {
            "tag_id": {"required": False, "allow_blank": True},
            "photo": {"required": False, "allow_null": True},
        }

    def get_latest_status(self, obj) -> str | None:
        if hasattr(obj, "latest_status"):
            return obj.latest_status
        return obj.medical_records.order_by("-recorded_at").values_list("status", flat=True).first()

    def validate_photo(self, f):
        if f and f.size > MAX_PHOTO_BYTES:
            raise serializers.ValidationError("Ukuran foto maksimal 5 MB.")
        return f

    def validate_tag_id(self, value):
        value = value.strip().upper()
        if not value:
            return ""
        user = self.context["request"].user
        qs = Animal.objects.filter(user=user, tag_id__iexact=value)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("Tag ternak sudah dipakai.")
        return value

    @transaction.atomic
    def create(self, validated):
        user = self.context["request"].user
        if not validated.get("tag_id"):
            validated["tag_id"] = generate_animal_tag(user, validated["species"])
        return Animal.objects.create(user=user, **validated)

    def update(self, instance, validated):
        if "photo" in validated and instance.photo:
            instance.photo.delete(save=False)
        return super().update(instance, validated)
