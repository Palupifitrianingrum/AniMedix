from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q

SPECIALIZATIONS = [
    ("ruminansia", "Ruminansia"),
    ("unggas", "Unggas"),
    ("babi", "Babi"),
    ("akuakultur", "Akuakultur"),
    ("umum", "Umum"),
]


class AppSettings(models.Model):
    """Pengaturan global yang diatur admin. Hanya boleh ada satu baris (id=1)."""

    tarif = models.PositiveIntegerField(default=35000)  # tarif konsultasi default (Rp)
    session_minutes = models.PositiveSmallIntegerField(
        default=30, validators=[MinValueValidator(5), MaxValueValidator(180)]
    )
    payment_minutes = models.PositiveSmallIntegerField(
        default=15, validators=[MinValueValidator(1), MaxValueValidator(120)]
    )
    vet_commission_percent = models.PositiveSmallIntegerField(
        default=80, validators=[MaxValueValidator(100)]  # bagian dokter dari tarif
    )
    ai_min_confidence = models.PositiveSmallIntegerField(default=70, validators=[MaxValueValidator(100)])
    ai_flag_low_confidence = models.BooleanField(default=True)
    ai_region_alert_threshold = models.PositiveSmallIntegerField(
        default=2, validators=[MinValueValidator(1), MaxValueValidator(20)]
    )
    community_ai_quota = models.PositiveSmallIntegerField(
        default=3, validators=[MinValueValidator(1), MaxValueValidator(20)]
    )

    class Meta:
        db_table = "app_settings"
        constraints = [models.CheckConstraint(condition=Q(id=1), name="app_settings_singleton")]

    @classmethod
    def load(cls):
        return cls.objects.get_or_create(pk=1)[0]
