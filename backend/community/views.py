from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema
from rest_framework import filters, generics, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.response import Response

from config.exceptions import BadRequest
from core.models import AppSettings

from .ai import CommunityAIError, ask_community_ai
from .models import CommunityAIQuery, CommunityComment, CommunityPost, PostLike, SavedPost
from .serializers import AskAISerializer, CommunityCommentSerializer, CommunityPostSerializer


def _base_posts_qs():
    return (
        CommunityPost.objects.select_related("user")
        .annotate(
            likes_count=Count("likes", distinct=True),
            comments_count=Count("comments", filter=Q(comments__deleted_at__isnull=True), distinct=True),
            reposts_count=Count("reposts", filter=Q(reposts__deleted_at__isnull=True), distinct=True),
        )
        .order_by("-created_at")
    )


class CommunityPostViewSet(viewsets.ModelViewSet):
    serializer_class = CommunityPostSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ["category"]
    search_fields = ["content"]

    def get_queryset(self):
        return _base_posts_qs().filter(deleted_at__isnull=True)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    def _check_owner_or_admin(self, obj):
        if obj.user_id != self.request.user.id and self.request.user.role != "admin":
            raise PermissionDenied()

    def perform_update(self, serializer):
        self._check_owner_or_admin(serializer.instance)
        serializer.save()

    def perform_destroy(self, instance):
        self._check_owner_or_admin(instance)
        instance.deleted_at = timezone.now()
        instance.save(update_fields=["deleted_at"])

    @extend_schema(request=None, responses={200: None})
    @action(detail=True, methods=["post"])
    def like(self, request, pk=None):
        post = self.get_object()
        obj, created = PostLike.objects.get_or_create(user=request.user, post=post)
        if not created:
            obj.delete()
        return Response({"liked": created})

    @extend_schema(request=None, responses={200: None})
    @action(detail=True, methods=["post"])
    def save(self, request, pk=None):
        post = self.get_object()
        obj, created = SavedPost.objects.get_or_create(user=request.user, post=post)
        if not created:
            obj.delete()
        return Response({"saved": created})

    @extend_schema(request=CommunityCommentSerializer, responses=CommunityCommentSerializer(many=True))
    @action(detail=True, methods=["get", "post"])
    def comments(self, request, pk=None):
        post = self.get_object()
        if request.method == "GET":
            qs = post.comments.filter(deleted_at__isnull=True).select_related("user")
            return Response(CommunityCommentSerializer(qs, many=True).data)
        s = CommunityCommentSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        parent_id = s.validated_data.get("parent_id")
        if parent_id and not post.comments.filter(pk=parent_id, deleted_at__isnull=True).exists():
            raise BadRequest("Komentar induk tidak ditemukan di topik ini.")
        c = CommunityComment.objects.create(
            post=post, user=request.user, parent_id=parent_id, content=s.validated_data["content"]
        )
        return Response(CommunityCommentSerializer(c).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=None, responses={201: CommunityPostSerializer})
    @action(detail=True, methods=["post"])
    def repost(self, request, pk=None):
        orig = self.get_object()
        target = orig.repost_of or orig
        note = (request.data.get("content") or "").strip() if isinstance(request.data, dict) else ""
        post = CommunityPost.objects.create(
            user=request.user,
            category=target.category,
            content=note or target.content,
            repost_of=target,
        )
        return Response(CommunityPostSerializer(post, context={"request": request}).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=AskAISerializer, responses={201: None})
    @action(detail=True, methods=["post"], url_path="ask-ai")
    @transaction.atomic
    def ask_ai(self, request, pk=None):
        s = AskAISerializer(data=request.data)
        s.is_valid(raise_exception=True)
        post = CommunityPost.objects.select_for_update().filter(pk=pk, deleted_at__isnull=True).first()
        if not post:
            raise NotFound("Topik tidak ditemukan.")
        limit = AppSettings.load().community_ai_quota
        if post.ai_quota_used >= limit:
            raise BadRequest("Kuota Tanya AI untuk topik ini sudah habis.")

        comments = list(post.comments.filter(deleted_at__isnull=True).select_related("user").order_by("-created_at")[:5])
        try:
            answer = ask_community_ai(post, comments, s.validated_data["question"])
        except CommunityAIError as exc:
            raise BadRequest(str(exc))

        q = CommunityAIQuery.objects.create(
            post=post, user=request.user, question=s.validated_data["question"], answer=answer
        )
        post.ai_quota_used += 1
        post.save(update_fields=["ai_quota_used"])
        return Response(
            {
                "id": str(q.id),
                "question": q.question,
                "answer": q.answer,
                "ai_quota_used": post.ai_quota_used,
                "remaining_quota": max(0, limit - post.ai_quota_used),
            },
            status=status.HTTP_201_CREATED,
        )


class ArchiveListView(generics.ListAPIView):
    serializer_class = CommunityPostSerializer

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return CommunityPost.objects.none()
        u = self.request.user
        tab = self.request.query_params.get("tab", "saved")
        qs = _base_posts_qs()
        if tab == "liked":
            return qs.filter(deleted_at__isnull=True, likes__user=u)
        if tab == "commented":
            return qs.filter(deleted_at__isnull=True, comments__user=u, comments__deleted_at__isnull=True).distinct()
        if tab == "saved":
            return qs.filter(deleted_at__isnull=True, saves__user=u)
        if tab == "deleted":
            return qs.filter(user=u, deleted_at__isnull=False)
        raise BadRequest("Parameter 'tab' harus liked, commented, saved, atau deleted.")
