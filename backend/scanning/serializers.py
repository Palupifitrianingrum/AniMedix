from rest_framework import serializers

from livestock.models import Animal

from .models import Scan

MAX_SCAN_BYTES = 5 * 1024 * 1024
DISCLAIMER = "Hasil ini bukan pengganti pemeriksaan dokter hewan."


class ScanCreateSerializer(serializers.Serializer):
    image = serializers.ImageField()
    species = serializers.ChoiceField(choices=Animal.SPECIES)
    animal = serializers.UUIDField(required=False, allow_null=True)
    animal_name = serializers.CharField(required=False, allow_blank=True, max_length=100, default="")
    symptoms_text = serializers.CharField(max_length=2000)
    health_metrics = serializers.JSONField(required=False, default=dict)
    region = serializers.CharField(required=False, allow_blank=True, max_length=100, default="")

    def validate_image(self, f):
        if f.size > MAX_SCAN_BYTES:
            raise serializers.ValidationError("Ukuran foto maksimal 5 MB.")
        return f

    def validate_symptoms_text(self, value):
        words = value.strip().split()
        if not words:
            raise serializers.ValidationError("Deskripsi kondisi wajib diisi.")
        if len(words) > 200:
            raise serializers.ValidationError("Deskripsi kondisi maksimal 200 kata.")
        return value.strip()

    def validate_health_metrics(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError("Data kesehatan harus berupa objek JSON.")
        return value


class ScanResultSerializer(serializers.ModelSerializer):
    animal = serializers.SerializerMethodField()
    image_url = serializers.SerializerMethodField()
    cv = serializers.SerializerMethodField()
    diagnosis = serializers.SerializerMethodField()
    ai_status = serializers.SerializerMethodField()
    disclaimer = serializers.SerializerMethodField()

    class Meta:
        model = Scan
        fields = [
            "id",
            "status",
            "scanned_at",
            "image_url",
            "species",
            "animal",
            "symptoms_text",
            "health_metrics",
            "needs_review",
            "cv",
            "diagnosis",
            "ai_status",
            "disclaimer",
        ]

    def _result(self, obj):
        if not hasattr(obj, "_cached_result"):
            obj._cached_result = obj.results.order_by("-created_at").first()
        return obj._cached_result

    def get_animal(self, obj) -> dict:
        return {
            "id": str(obj.animal_id),
            "tag_id": obj.animal.tag_id,
            "name_or_code": obj.animal.name_or_code,
            "created": bool(self.context.get("animal_created", False)),
        }

    def get_image_url(self, obj) -> str:
        req = self.context.get("request")
        rel = obj.image_url
        return req.build_absolute_uri(rel) if (req and rel) else rel

    def get_cv(self, obj) -> dict:
        res = self._result(obj)
        if not res or not res.cv_label:
            return {"available": False, "label": None, "confidence": None, "probs": {}}
        return {
            "available": True,
            "label": res.cv_label,
            "confidence": res.cv_probs.get(res.cv_label),
            "probs": res.cv_probs,
        }

    def get_diagnosis(self, obj) -> dict:
        res = self._result(obj)
        return res.ai_analysis if res else {}

    def get_ai_status(self, obj) -> str:
        res = self._result(obj)
        return res.ai_status if res else "skipped"

    def get_disclaimer(self, obj) -> str:
        return DISCLAIMER
