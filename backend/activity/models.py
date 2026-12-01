import uuid

from django.conf import settings
from django.db import models


class ActivityLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="activity_logs"
    )
    activity_type = models.CharField(max_length=50)
    role = models.CharField(max_length=20, blank=True)
    text = models.TextField(blank=True)
    reference_id = models.UUIDField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "activity_logs"
        ordering = ["-created_at"]


def log_activity(user, activity_type: str, text: str, reference_id=None) -> ActivityLog:
    return ActivityLog.objects.create(
        user=user,
        activity_type=activity_type,
        role=getattr(user, "role", ""),
        text=text,
        reference_id=reference_id,
    )


class Notification(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    title = models.CharField(max_length=200)
    message = models.TextField()
    notif_type = models.CharField(max_length=50, default="info")
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "notifications"
        ordering = ["-created_at"]


def notify(user, title: str, message: str, notif_type: str = "info") -> Notification:
    return Notification.objects.create(user=user, title=title, message=message, notif_type=notif_type)
