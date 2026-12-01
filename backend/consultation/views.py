from django.db import transaction
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsPeternak, IsVerifiedVet
from config.exceptions import BadRequest

from .midtrans import MidtransError, create_qris_charge, verify_signature
from .models import Consultation, Payment
from .serializers import (
    ConsultationCreateSerializer,
    ConsultationSerializer,
    PaymentSerializer,
    RejectConsultationSerializer,
)


def _sync_expired(payment: Payment) -> None:
    if payment.status == "pending" and payment.expires_at and timezone.now() > payment.expires_at:
        payment.status = "expired"
        payment.save(update_fields=["status"])


class ConsultationViewSet(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    serializer_class = ConsultationSerializer

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Consultation.objects.none()
        u = self.request.user
        qs = Consultation.objects.select_related("user", "vet").prefetch_related("payments")
        if u.role == "admin":
            return qs
        if u.role == "dokter":
            return qs.filter(vet=u)
        return qs.filter(user=u)

    def get_permissions(self):
        if self.action in ("create", "pay"):
            return [IsPeternak()]
        if self.action in ("accept", "reject"):
            return [IsVerifiedVet()]
        return super().get_permissions()

    @extend_schema(request=ConsultationCreateSerializer, responses={201: ConsultationSerializer})
    def create(self, request, *args, **kwargs):
        s = ConsultationCreateSerializer(data=request.data, context={"request": request})
        s.is_valid(raise_exception=True)
        consultation = s.save()
        return Response(ConsultationSerializer(consultation).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=None, responses=PaymentSerializer)
    @action(detail=True, methods=["post"])
    def pay(self, request, pk=None):
        consultation = self.get_object()
        if consultation.status != "menunggu":
            raise BadRequest("Konsultasi tidak dalam status menunggu pembayaran.")
        payment = consultation.payments.order_by("-created_at").first()
        _sync_expired(payment)
        if payment.status == "expired":
            raise BadRequest("Batas waktu pembayaran telah habis.")
        if payment.status != "pending":
            raise BadRequest("Pembayaran sudah diproses.")
        if not payment.qris_url:
            try:
                payment.qris_url = create_qris_charge(payment)
            except MidtransError as exc:
                raise BadRequest(str(exc))
            payment.save(update_fields=["qris_url"])
        return Response(PaymentSerializer(payment).data)

    @extend_schema(request=None, responses=ConsultationSerializer)
    @action(detail=True, methods=["post"])
    def accept(self, request, pk=None):
        consultation = self.get_object()
        if consultation.status != "menunggu":
            raise BadRequest("Transisi status tidak valid.")
        payment = consultation.payments.order_by("-created_at").first()
        _sync_expired(payment)
        if not payment or payment.status != "paid":
            raise BadRequest("Pembayaran belum lunas.")
        consultation.status = "berlangsung"
        consultation.started_at = timezone.now()
        consultation.save(update_fields=["status", "started_at"])
        return Response(ConsultationSerializer(consultation).data)

    @extend_schema(request=RejectConsultationSerializer, responses=ConsultationSerializer)
    @action(detail=True, methods=["post"])
    @transaction.atomic
    def reject(self, request, pk=None):
        consultation = self.get_object()
        if consultation.status != "menunggu":
            raise BadRequest("Transisi status tidak valid.")
        s = RejectConsultationSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        consultation.status = "ditolak"
        consultation.rejection_reason = s.validated_data["reason"]
        consultation.ended_at = timezone.now()
        consultation.save(update_fields=["status", "rejection_reason", "ended_at"])
        payment = consultation.payments.order_by("-created_at").first()
        if payment and payment.status == "paid":
            payment.status = "refunded"
            payment.save(update_fields=["status"])
        return Response(ConsultationSerializer(consultation).data)

    @extend_schema(request=None, responses=ConsultationSerializer)
    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        consultation = self.get_object()
        if request.user.id not in (consultation.user_id, consultation.vet_id):
            raise PermissionDenied()
        if consultation.status != "berlangsung":
            raise BadRequest("Hanya konsultasi berlangsung yang dapat diselesaikan.")
        consultation.status = "selesai"
        consultation.ended_at = timezone.now()
        consultation.save(update_fields=["status", "ended_at"])
        return Response(ConsultationSerializer(consultation).data)


class MidtransWebhookView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(request=None, responses={200: None})
    @transaction.atomic
    def post(self, request):
        order_id = str(request.data.get("order_id", ""))
        status_code = str(request.data.get("status_code", ""))
        gross_amount = str(request.data.get("gross_amount", ""))
        signature_key = str(request.data.get("signature_key", ""))
        if not verify_signature(order_id, status_code, gross_amount, signature_key):
            raise PermissionDenied("Signature tidak valid.")

        payment = Payment.objects.select_for_update().filter(order_id=order_id).first()
        if not payment:
            return Response({"detail": "OK"})

        tx = request.data.get("transaction_status")
        now = timezone.now()
        if tx in ("settlement", "capture") and payment.status == "pending":
            if payment.expires_at and now > payment.expires_at:
                payment.status = "expired"
            else:
                payment.status = "paid"
                payment.paid_at = now
            payment.save(update_fields=["status", "paid_at"])
        elif tx in ("expire", "cancel", "deny") and payment.status == "pending":
            payment.status = "expired"
            payment.save(update_fields=["status"])
        elif tx == "refund" and payment.status == "paid":
            payment.status = "refunded"
            payment.save(update_fields=["status"])
        return Response({"detail": "OK"})
