from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import generics, mixins, viewsets

from accounts.permissions import IsAdmin
from consultation.models import Payment
from scanning.models import Scan

from .models import log_activity
from .serializers import AdminScanSerializer, AdminScanUpdateSerializer, AdminTransactionSerializer


class AdminTransactionListView(generics.ListAPIView):
    queryset = Payment.objects.select_related("consultation__user", "consultation__vet").order_by("-created_at")
    serializer_class = AdminTransactionSerializer
    permission_classes = [IsAdmin]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["status", "is_disbursed"]


class AdminScanViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    queryset = Scan.objects.select_related("user", "animal").order_by("-scanned_at")
    permission_classes = [IsAdmin]
    http_method_names = ["get", "patch", "head", "options"]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["needs_review", "review_status", "region"]

    def get_serializer_class(self):
        return AdminScanUpdateSerializer if self.request.method == "PATCH" else AdminScanSerializer

    def partial_update(self, request, *args, **kwargs):
        instance = self.get_object()
        s = self.get_serializer(instance, data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        scan = s.save()
        log_activity(request.user, "scan_reviewed", f"Scan {scan.id} -> {scan.review_status}", scan.id)
        return self.retrieve(request, *args, **kwargs)
