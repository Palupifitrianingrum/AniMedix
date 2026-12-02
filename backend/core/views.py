from rest_framework import generics
from rest_framework.permissions import IsAuthenticated

from accounts.permissions import IsAdmin

from .models import AppSettings
from .serializers import AdminSettingsSerializer, PublicSettingsSerializer


class PublicSettingsView(generics.RetrieveAPIView):
    """Tarif dan durasi yang perlu diketahui semua pengguna."""

    serializer_class = PublicSettingsSerializer
    permission_classes = [IsAuthenticated]

    def get_object(self):
        return AppSettings.load()


class AdminSettingsView(generics.RetrieveUpdateAPIView):
    serializer_class = AdminSettingsSerializer
    permission_classes = [IsAdmin]
    http_method_names = ["get", "patch", "head", "options"]

    def get_object(self):
        return AppSettings.load()
