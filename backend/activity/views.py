from datetime import timedelta
from decimal import Decimal

from django.db.models import Count, Q, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema
from rest_framework import generics, mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User, VetProfile
from accounts.permissions import IsAdmin
from consultation.models import Consultation, Payment
from core.models import AppSettings
from livestock.models import Animal
from scanning.models import DetectionResult, Scan

from .models import ActivityLog, Notification, log_activity
from .serializers import (
    ActivityLogSerializer,
    AdminScanSerializer,
    AdminScanUpdateSerializer,
    AdminTransactionSerializer,
    NotificationSerializer,
    RegionAlertNotifySerializer,
)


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
    queryset = Scan.objects.select_related("user", "animal").prefetch_related("results__disease").order_by("-scanned_at")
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


class AdminRegionAlertView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(responses={200: None})
    def get(self, request):
        threshold = AppSettings.load().ai_region_alert_threshold
        rows = (
            DetectionResult.objects.filter(disease__severity_level__iexact="Tinggi")
            .exclude(scan__region="")
            .values("scan__region", "disease__name")
            .annotate(case_count=Count("id"))
            .filter(case_count__gte=threshold)
            .order_by("-case_count")
        )
        data = [{"region": r["scan__region"], "disease": r["disease__name"], "case_count": r["case_count"]} for r in rows]
        return Response(data)


class AdminRegionNotifyView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(request=RegionAlertNotifySerializer, responses={200: None})
    def post(self, request):
        s = RegionAlertNotifySerializer(data=request.data)
        s.is_valid(raise_exception=True)
        region = s.validated_data["region"]
        disease = s.validated_data["disease_name"]
        msg = s.validated_data["message"] or f"Waspada kasus {disease} terdeteksi di wilayah {region}."

        targets = User.objects.filter(
            Q(address__icontains=region) | Q(scans__region__iexact=region),
            role="peternak",
            is_active=True,
        ).distinct()
        notifs = [
            Notification(user=u, title=f"Peringatan Wilayah: {disease}", message=msg, notif_type="region_alert")
            for u in targets
        ]
        Notification.objects.bulk_create(notifs)
        log_activity(request.user, "region_alert", f"Peringatan {disease} ke {region} ({len(notifs)} peternak)")
        return Response({"sent_count": len(notifs)})


class AdminStatsView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(responses={200: None})
    def get(self, request):
        since = timezone.now() - timedelta(days=7)
        users_by_role = dict(User.objects.values_list("role").annotate(c=Count("id")))
        consult_by_status = dict(Consultation.objects.values_list("status").annotate(c=Count("id")))
        revenue = Payment.objects.filter(status="paid").aggregate(total=Sum("amount"))["total"] or Decimal("0")
        pending_comm = (
            Payment.objects.filter(status="paid", consultation__status="selesai", is_disbursed=False).aggregate(
                total=Sum("vet_commission")
            )["total"]
            or Decimal("0")
        )
        scans_7d = {
            str(r["d"]): r["c"]
            for r in Scan.objects.filter(scanned_at__gte=since).annotate(d=TruncDate("scanned_at")).values("d").annotate(c=Count("id"))
        }
        consults_7d = {
            str(r["d"]): r["c"]
            for r in Consultation.objects.filter(created_at__gte=since).annotate(d=TruncDate("created_at")).values("d").annotate(c=Count("id"))
        }
        return Response(
            {
                "users_total": sum(users_by_role.values()),
                "users_by_role": users_by_role,
                "vets_pending": VetProfile.objects.filter(submitted_at__isnull=False, verification_status="pending").count(),
                "animals_total": Animal.objects.count(),
                "scans_total": Scan.objects.count(),
                "scans_needs_review": Scan.objects.filter(needs_review=True).count(),
                "consultations_by_status": consult_by_status,
                "revenue_paid": float(revenue),
                "commission_pending_disburse": float(pending_comm),
                "daily_trend": {"scans_7d": scans_7d, "consultations_7d": consults_7d},
            }
        )


class AdminLogListView(generics.ListAPIView):
    queryset = ActivityLog.objects.select_related("user").order_by("-created_at")
    serializer_class = ActivityLogSerializer
    permission_classes = [IsAdmin]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["activity_type", "role"]


class NotificationViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    serializer_class = NotificationSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["is_read"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Notification.objects.none()
        return Notification.objects.filter(user=self.request.user)

    @extend_schema(request=None, responses=NotificationSerializer)
    @action(detail=True, methods=["post"])
    def read(self, request, pk=None):
        notif = self.get_object()
        if not notif.is_read:
            notif.is_read = True
            notif.save(update_fields=["is_read"])
        return Response(NotificationSerializer(notif).data)

    @extend_schema(request=None, responses={200: None})
    @action(detail=False, methods=["post"], url_path="read-all")
    def read_all(self, request):
        updated = self.get_queryset().filter(is_read=False).update(is_read=True)
        return Response({"updated": updated})
