import uuid

from django.conf import settings
from django.db import models


class EducationArticle(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    author = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    title = models.CharField(max_length=255)
    slug = models.SlugField(max_length=255, unique=True)
    summary = models.TextField(blank=True)
    category = models.CharField(max_length=100)
    content = models.TextField()
    read_minutes = models.PositiveSmallIntegerField(default=3)
    featured = models.BooleanField(default=False)
    tags = models.JSONField(default=list, blank=True)
    published_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "education_articles"
        ordering = ["-published_at", "title"]

    def __str__(self):
        return self.title
