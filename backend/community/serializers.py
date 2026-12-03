from rest_framework import serializers

from .models import CommunityAIQuery, CommunityComment, CommunityPost


class CommunityPostSerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source="user.full_name", read_only=True)
    author_role = serializers.CharField(source="user.role", read_only=True)
    likes_count = serializers.IntegerField(read_only=True, default=0)
    comments_count = serializers.IntegerField(read_only=True, default=0)
    reposts_count = serializers.IntegerField(read_only=True, default=0)
    is_liked = serializers.SerializerMethodField()
    is_saved = serializers.SerializerMethodField()

    class Meta:
        model = CommunityPost
        fields = [
            "id",
            "user",
            "author_name",
            "author_role",
            "category",
            "content",
            "repost_of",
            "ai_quota_used",
            "likes_count",
            "comments_count",
            "reposts_count",
            "is_liked",
            "is_saved",
            "deleted_at",
            "created_at",
        ]
        read_only_fields = ["id", "user", "author_name", "author_role", "repost_of", "ai_quota_used", "deleted_at", "created_at"]

    def _has(self, rel, obj) -> bool:
        req = self.context.get("request")
        if not req or not req.user.is_authenticated:
            return False
        return getattr(obj, rel).filter(user=req.user).exists()

    def get_is_liked(self, obj) -> bool:
        return self._has("likes", obj)

    def get_is_saved(self, obj) -> bool:
        return self._has("saves", obj)


class CommunityCommentSerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source="user.full_name", read_only=True)
    author_role = serializers.CharField(source="user.role", read_only=True)
    parent_id = serializers.UUIDField(required=False, allow_null=True)

    class Meta:
        model = CommunityComment
        fields = ["id", "user", "author_name", "author_role", "parent_id", "content", "created_at"]
        read_only_fields = ["id", "user", "author_name", "author_role", "created_at"]


class AskAISerializer(serializers.Serializer):
    question = serializers.CharField(max_length=500)


class CommunityAIQuerySerializer(serializers.ModelSerializer):
    class Meta:
        model = CommunityAIQuery
        fields = ["id", "question", "answer", "created_at"]
        read_only_fields = fields
