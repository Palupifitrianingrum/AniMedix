from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, viewsets

from accounts.permissions import IsOwner, IsPeternak

from .models import Animal
from .serializers import AnimalSerializer


class AnimalViewSet(viewsets.ModelViewSet):
    serializer_class = AnimalSerializer
    permission_classes = [IsPeternak, IsOwner]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ["species"]
    search_fields = ["name_or_code", "tag_id", "breed"]
    ordering_fields = ["created_at", "name_or_code", "tag_id"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Animal.objects.none()
        qs = Animal.objects.all()
        return qs.filter(user=self.request.user) if self.action == "list" else qs
