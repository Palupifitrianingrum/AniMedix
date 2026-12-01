from rest_framework import serializers

from .models import EducationArticle


class EducationArticleSerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source="author.full_name", read_only=True, default=None)

    class Meta:
        model = EducationArticle
        fields = [
            "id",
            "author",
            "author_name",
            "title",
            "slug",
            "summary",
            "category",
            "content",
            "read_minutes",
            "featured",
            "tags",
            "published_at",
        ]
        read_only_fields = ["id", "author", "author_name"]
