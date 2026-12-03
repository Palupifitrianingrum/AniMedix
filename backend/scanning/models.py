import uuid

from django.conf import settings
from django.db import models

from accounts.models import PrivateStorage
from core.models import SPECIALIZATIONS
from livestock.models import Animal


def scan_image_path(instance, filename):
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "jpg"
    return f"scans/{uuid.uuid4().hex}.{ext}"


class Disease(models.Model):
    SEVERITY = [("Rendah", "Rendah"), ("Sedang", "Sedang"), ("Tinggi", "Tinggi")]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=100, unique=True)
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True)
    recommendation = models.TextField(blank=True)
    severity_level = models.CharField(max_length=50, choices=SEVERITY, default="Sedang")
    recommended_specialization = models.CharField(max_length=100, choices=SPECIALIZATIONS, blank=True)

    class Meta:
        db_table = "diseases"
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} ({self.code})"


class Scan(models.Model):
    STATUS = [("processing", "Processing"), ("done", "Done"), ("failed", "Failed")]
    REVIEW_STATUS = [("Baru", "Baru"), ("Ditinjau", "Ditinjau"), ("Diteruskan", "Diteruskan")]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="scans")
    animal = models.ForeignKey("livestock.Animal", on_delete=models.CASCADE, related_name="scans")
    species = models.CharField(max_length=50, choices=Animal.SPECIES, default="sapi_kerbau")
    image = models.ImageField(upload_to=scan_image_path, storage=PrivateStorage(), blank=True)
    symptoms_text = models.TextField(blank=True)
    health_metrics = models.JSONField(default=dict, blank=True)
    status = models.CharField(max_length=20, choices=STATUS, default="processing")
    needs_review = models.BooleanField(default=False)
    review_status = models.CharField(max_length=20, choices=REVIEW_STATUS, default="Baru")
    admin_advice = models.TextField(blank=True)
    region = models.CharField(max_length=100, blank=True)
    scanned_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "scans"
        ordering = ["-scanned_at"]

    @property
    def image_url(self) -> str:
        return f"/api/scans/{self.id}/image/" if self.image else ""


class DetectionResult(models.Model):
    AI_STATUS = [("ok", "OK"), ("fallback", "Fallback"), ("skipped", "Skipped")]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    scan = models.ForeignKey(Scan, on_delete=models.CASCADE, related_name="results")
    disease = models.ForeignKey(Disease, null=True, blank=True, on_delete=models.SET_NULL, related_name="detections")
    confidence_score = models.DecimalField(max_digits=5, decimal_places=2)
    cv_label = models.CharField(max_length=100, blank=True)
    cv_probs = models.JSONField(default=dict, blank=True)
    ai_analysis = models.JSONField(default=dict, blank=True)
    ai_model = models.CharField(max_length=100, blank=True)
    ai_status = models.CharField(max_length=20, choices=AI_STATUS, default="ok")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "detection_results"


class MedicalRecord(models.Model):
    STATUS = [("aktif", "Aktif"), ("sembuh", "Sembuh"), ("dalam_perawatan", "Dalam perawatan")]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    animal = models.ForeignKey("livestock.Animal", on_delete=models.CASCADE, related_name="medical_records")
    disease = models.ForeignKey(Disease, null=True, blank=True, on_delete=models.SET_NULL)
    detection_result = models.ForeignKey(DetectionResult, null=True, blank=True, on_delete=models.SET_NULL)
    consultation = models.ForeignKey(
        "consultation.Consultation", null=True, blank=True, on_delete=models.SET_NULL, related_name="medical_records"
    )
    notes = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=STATUS)
    recorded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "medical_records"
        ordering = ["-recorded_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(status__in=["aktif", "sembuh", "dalam_perawatan"]),
                name="medical_records_status_valid",
            )
        ]
