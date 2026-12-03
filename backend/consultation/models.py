import uuid

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

User = settings.AUTH_USER_MODEL


class Consultation(models.Model):
    STATUS = [
        ("menunggu", "Menunggu"),
        ("berlangsung", "Berlangsung"),
        ("selesai", "Selesai"),
        ("ditolak", "Ditolak"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="consultations")
    vet = models.ForeignKey(User, on_delete=models.CASCADE, related_name="vet_consultations")
    animal = models.ForeignKey("livestock.Animal", on_delete=models.CASCADE, related_name="consultations")
    scan = models.ForeignKey(
        "scanning.Scan", null=True, blank=True, on_delete=models.SET_NULL, related_name="consultations"
    )
    notes = models.TextField(blank=True)
    rejection_reason = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=STATUS, default="menunggu")
    created_at = models.DateTimeField(auto_now_add=True)
    started_at = models.DateTimeField(null=True, blank=True)
    ended_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "consultations"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(status__in=["menunggu", "berlangsung", "selesai", "ditolak"]),
                name="consultations_status_valid",
            )
        ]


class ChatMessage(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    consultation = models.ForeignKey(Consultation, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey(User, on_delete=models.CASCADE)
    message = models.TextField()
    sent_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "chat_messages"
        ordering = ["sent_at"]


class Payment(models.Model):
    STATUS = [
        ("pending", "Pending"),
        ("paid", "Paid"),
        ("expired", "Expired"),
        ("refunded", "Refunded"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    consultation = models.ForeignKey(Consultation, on_delete=models.CASCADE, related_name="payments")
    order_id = models.CharField(max_length=64, unique=True)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    vet_commission = models.DecimalField(max_digits=12, decimal_places=2)
    status = models.CharField(max_length=20, choices=STATUS, default="pending")
    qris_url = models.TextField(blank=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    is_disbursed = models.BooleanField(default=False)  # flag cair untuk komisi dokter
    disbursed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "payments"
        constraints = [
            models.CheckConstraint(
                condition=models.Q(status__in=["pending", "paid", "expired", "refunded"]),
                name="payments_status_valid",
            )
        ]


class VetReview(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    consultation = models.OneToOneField(Consultation, on_delete=models.CASCADE, related_name="review")
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="vet_reviews_given")
    vet = models.ForeignKey(User, on_delete=models.CASCADE, related_name="vet_reviews")
    rating = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    comment = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "vet_reviews"
        constraints = [
            models.CheckConstraint(
                condition=models.Q(rating__gte=1, rating__lte=5),
                name="vet_reviews_rating_range",
            )
        ]
