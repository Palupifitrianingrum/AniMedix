from django.db.models import Count, Q
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema
from rest_framework import filters, generics, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from config.exceptions import BadRequest

from .models import CommunityComment, CommunityPost, PostLike, SavedPost
from .serializers import CommunityCommentSerializer, CommunityPostSerializer


def _base_posts_qs():
    return (
        CommunityPost.objects.select_related("user")
        .annotate(
            likes_count=Count("likes", distinct=True),
            comments_count=Count("comments", filter=Q(comments__deleted_at__isnull=True), distinct=True),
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
        c = CommunityComment.objects.create(post=post, user=request.user, content=s.validated_data["content"])
        return Response(CommunityCommentSerializer(c).data, status=status.HTTP_201_CREATED)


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
