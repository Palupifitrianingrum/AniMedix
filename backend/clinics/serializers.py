from rest_framework import serializers

from .models import Clinic


class ClinicSerializer(serializers.ModelSerializer):
    distance_km = serializers.SerializerMethodField()

    class Meta:
        model = Clinic
        fields = [
            "id",
            "name",
            "address",
            "province",
            "regency",
            "district",
            "latitude",
            "longitude",
            "phone",
            "operating_hours",
            "services",
            "schedule",
            "rating",
            "distance_km",
            "created_at",
        ]
        read_only_fields = ["id", "created_at", "distance_km"]

    def get_distance_km(self, obj) -> float | None:
        return getattr(obj, "distance_km", None)
