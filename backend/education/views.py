from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, viewsets
from rest_framework.permissions import AllowAny

from accounts.permissions import IsAdmin

from .models import EducationArticle
from .serializers import EducationArticleSerializer


class EducationArticleViewSet(viewsets.ModelViewSet):
    serializer_class = EducationArticleSerializer
    lookup_field = "slug"
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ["category", "featured"]
    search_fields = ["title", "summary", "content"]

    def get_permissions(self):
        return [AllowAny()] if self.action in ("list", "retrieve") else [IsAdmin()]

    def get_queryset(self):
        qs = EducationArticle.objects.select_related("author")
        if self.request.user.is_authenticated and self.request.user.role == "admin":
            return qs
        return qs.filter(published_at__isnull=False)

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)
