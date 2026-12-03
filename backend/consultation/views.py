from datetime import timedelta

from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin, IsPeternak, IsVerifiedVet
from activity.models import log_activity, notify
from config.exceptions import BadRequest
from core.models import AppSettings
from scanning.models import MedicalRecord

from .midtrans import MidtransError, create_qris_charge, get_transaction_status, verify_signature
from .models import ChatMessage, Consultation, Payment
from .serializers import (
    ChatMessageSerializer,
    ConsultationCreateSerializer,
    ConsultationSerializer,
    PaymentSerializer,
    RejectConsultationSerializer,
    VetReviewSerializer,
)


def _sync_expired(payment: Payment) -> None:
    if payment.status == "pending" and payment.expires_at and timezone.now() > payment.expires_at:
        payment.status = "expired"
        payment.save(update_fields=["status"])


def _apply_midtrans_status(payment: Payment, tx: str | None) -> None:
    now = timezone.now()
    if tx in ("settlement", "capture") and payment.status == "pending":
        if payment.expires_at and now > payment.expires_at:
            payment.status = "expired"
        else:
            payment.status = "paid"
            payment.paid_at = now
            notify(
                payment.consultation.user,
                "Pembayaran Lunas",
                f"Pembayaran konsultasi {payment.order_id} berhasil diterima.",
                "payment_paid",
            )
            notify(
                payment.consultation.vet,
                "Pembayaran Konsultasi Lunas",
                f"Pembayaran {payment.order_id} lunas. Anda dapat memulai sesi konsultasi.",
                "payment_paid",
            )
        payment.save(update_fields=["status", "paid_at"])
    elif tx in ("expire", "cancel", "deny") and payment.status == "pending":
        payment.status = "expired"
        payment.save(update_fields=["status"])
    elif tx == "refund" and payment.status == "paid":
        payment.status = "refunded"
        payment.save(update_fields=["status"])


def _sync_payment_with_midtrans(payment: Payment | None) -> None:
    if not payment:
        return
    _sync_expired(payment)
    if payment.status == "pending" and payment.qris_url:
        tx = get_transaction_status(payment.order_id)
        if tx:
            with transaction.atomic():
                locked = Payment.objects.select_for_update().filter(pk=payment.pk).first()
                if locked:
                    _apply_midtrans_status(locked, tx)
                    payment.status = locked.status
                    payment.paid_at = locked.paid_at


def _complete_consultation(consultation: Consultation) -> None:
    consultation.status = "selesai"
    consultation.ended_at = timezone.now()
    consultation.save(update_fields=["status", "ended_at"])
    MedicalRecord.objects.create(
        animal=consultation.animal,
        consultation=consultation,
        notes=consultation.notes or f"Konsultasi selesai dengan {consultation.vet.full_name}",
        status="dalam_perawatan",
    )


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
        qs = Consultation.objects.select_related("user", "vet", "animal").prefetch_related("payments")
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

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        payment = instance.payments.order_by("-created_at").first()
        _sync_payment_with_midtrans(payment)
        return Response(self.get_serializer(instance).data)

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
        _sync_payment_with_midtrans(payment)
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
    @transaction.atomic
    def complete(self, request, pk=None):
        consultation = self.get_object()
        if request.user.id not in (consultation.user_id, consultation.vet_id):
            raise PermissionDenied()
        if consultation.status != "berlangsung":
            raise BadRequest("Hanya konsultasi berlangsung yang dapat diselesaikan.")
        _complete_consultation(consultation)
        return Response(ConsultationSerializer(consultation).data)

    @extend_schema(request=ChatMessageSerializer, responses=ChatMessageSerializer(many=True))
    @action(detail=True, methods=["get", "post"])
    def messages(self, request, pk=None):
        consultation = self.get_object()
        if request.user.id not in (consultation.user_id, consultation.vet_id):
            raise PermissionDenied()

        if request.method == "GET":
            qs = consultation.messages.select_related("sender")
            after = request.query_params.get("after")
            if after:
                dt = parse_datetime(after)
                if dt is None:
                    raise BadRequest("Format parameter 'after' harus ISO datetime.")
                qs = qs.filter(sent_at__gt=dt)
            return Response(ChatMessageSerializer(qs, many=True).data)

        if consultation.status != "berlangsung":
            raise BadRequest("Chat hanya tersedia saat konsultasi berlangsung.")
        payment = consultation.payments.order_by("-created_at").first()
        if not payment or payment.status != "paid":
            raise BadRequest("Pembayaran belum lunas.")

        session_limit = timedelta(minutes=AppSettings.load().session_minutes)
        if consultation.started_at and timezone.now() > consultation.started_at + session_limit:
            _complete_consultation(consultation)
            raise BadRequest("Sesi konsultasi telah berakhir.")

        s = ChatMessageSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        msg = ChatMessage.objects.create(
            consultation=consultation, sender=request.user, message=s.validated_data["message"]
        )
        return Response(ChatMessageSerializer(msg).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=VetReviewSerializer, responses={201: VetReviewSerializer})
    @action(detail=True, methods=["post"])
    def review(self, request, pk=None):
        consultation = self.get_object()
        if consultation.user_id != request.user.id:
            raise PermissionDenied()
        if consultation.status != "selesai":
            raise BadRequest("Ulasan hanya dapat diberikan setelah konsultasi selesai.")
        if hasattr(consultation, "review"):
            raise BadRequest("Ulasan sudah diberikan.")
        s = VetReviewSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        rev = s.save(consultation=consultation, user=consultation.user, vet=consultation.vet)
        return Response(VetReviewSerializer(rev).data, status=status.HTTP_201_CREATED)


class AdminPaymentDisburseView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(request=None, responses=PaymentSerializer)
    def post(self, request, pk=None):
        payment = Payment.objects.select_related("consultation").filter(pk=pk).first()
        if not payment:
            raise BadRequest("Pembayaran tidak ditemukan.")
        if payment.status != "paid" or payment.consultation.status != "selesai":
            raise BadRequest("Pembayaran hanya bisa dicairkan setelah lunas dan konsultasi selesai.")
        if payment.is_disbursed:
            raise BadRequest("Komisi sudah dicairkan.")
        payment.is_disbursed = True
        payment.disbursed_at = timezone.now()
        payment.save(update_fields=["is_disbursed", "disbursed_at"])
        log_activity(request.user, "payment_disbursed", f"Komisi {payment.order_id} dicairkan", payment.id)
        notify(
            payment.consultation.vet,
            "Komisi Dicairkan",
            f"Komisi untuk order {payment.order_id} sebesar Rp{int(payment.vet_commission)} telah dicairkan.",
            "payment_disbursed",
        )
        return Response(PaymentSerializer(payment).data)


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

        _apply_midtrans_status(payment, request.data.get("transaction_status"))
        return Response({"detail": "OK"})
