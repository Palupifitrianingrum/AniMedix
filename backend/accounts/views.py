from decimal import Decimal

import django_filters
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Avg, Count, Q, Sum
from django.db.models.functions import TruncDate
from django.http import FileResponse
from rest_framework import filters, generics, mixins, serializers, status, viewsets
from rest_framework.exceptions import NotFound
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from activity.models import log_activity, notify
from config.exceptions import BadRequest
from consultation.models import Payment
from core.models import AppSettings

from .models import User, UserPreference, VetProfile
from .otp import check_email_rate_limit, issue_otp, verify_otp
from .permissions import IsAdmin, IsDokter, IsPeternak
from .serializers import (
    AdminVetSerializer,
    AuthResponseSerializer,
    ChangePasswordSerializer,
    DetailSerializer,
    ForgotPasswordSerializer,
    LoginSerializer,
    LogoutSerializer,
    ProfileUpdateSerializer,
    RegisterResponseSerializer,
    RegisterSerializer,
    ResendOTPSerializer,
    ResetPasswordSerializer,
    UserActiveSerializer,
    UserPreferenceSerializer,
    UserSerializer,
    VerifyEmailSerializer,
    VetListSerializer,
    VetProfileSerializer,
    VetVerificationSerializer,
)


def revoke_all_tokens(user):
    for token in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=token)


@extend_schema(responses={201: RegisterResponseSerializer})
class RegisterView(generics.CreateAPIView):
    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "register"

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(
            {"detail": "Kode OTP dikirim ke email Anda.", "user": UserSerializer(user, context={"request": request}).data},
            status=status.HTTP_201_CREATED,
        )


class VerifyEmailView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(request=VerifyEmailSerializer, responses=AuthResponseSerializer)
    def post(self, request):
        serializer = VerifyEmailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].strip().lower()
        code = serializer.validated_data["code"]
        user = User.objects.filter(email__iexact=email).first()
        if not user or not verify_otp(user, "verify_email", code):
            raise BadRequest("Kode OTP tidak valid atau sudah kedaluwarsa.")
        if not user.is_active:
            raise BadRequest("Akun sedang ditangguhkan.")
        if not user.email_verified:
            user.email_verified = True
            user.save(update_fields=["email_verified"])
        refresh = RefreshToken.for_user(user)
        return Response(
            {"access": str(refresh.access_token), "refresh": str(refresh), "user": UserSerializer(user, context={"request": request}).data}
        )


class ResendOTPView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(request=ResendOTPSerializer, responses=DetailSerializer)
    def post(self, request):
        serializer = ResendOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].strip().lower()
        user = User.objects.filter(email__iexact=email).first()
        if user and not user.email_verified:
            issue_otp(user, "verify_email", enforce_cooldown=True)
        return Response({"detail": "Jika email terdaftar dan belum terverifikasi, kode OTP telah dikirim."})


class ForgotPasswordView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(request=ForgotPasswordSerializer, responses=DetailSerializer)
    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].strip().lower()
        check_email_rate_limit(email, "reset_password")
        user = User.objects.filter(email__iexact=email, email_verified=True, is_active=True).first()
        if user:
            issue_otp(user, "reset_password")
        return Response({"detail": "Jika email terdaftar, kode reset password telah dikirim."})


class ResetPasswordView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(request=ResetPasswordSerializer, responses=DetailSerializer)
    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].strip().lower()
        code = serializer.validated_data["code"]
        new_password = serializer.validated_data["new_password"]

        user = User.objects.filter(email__iexact=email, email_verified=True, is_active=True).first()
        if not user or not verify_otp(user, "reset_password", code):
            raise BadRequest("Kode OTP tidak valid atau sudah kedaluwarsa.")
        try:
            validate_password(new_password, user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"new_password": list(exc.messages)})

        user.set_password(new_password)
        user.save(update_fields=["password"])
        revoke_all_tokens(user)
        return Response({"detail": "Password berhasil direset. Silakan login kembali."})


@extend_schema(responses=AuthResponseSerializer)
class LoginView(TokenObtainPairView):
    serializer_class = LoginSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"


class LogoutView(APIView):
    @extend_schema(request=LogoutSerializer, responses={205: None})
    def post(self, request):
        try:
            RefreshToken(request.data.get("refresh", "")).blacklist()
        except TokenError:
            return Response({"refresh": ["Token tidak valid."]}, status=status.HTTP_400_BAD_REQUEST)
        return Response(status=status.HTTP_205_RESET_CONTENT)


class PasswordChangeView(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "password"

    @extend_schema(request=ChangePasswordSerializer, responses=DetailSerializer)
    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password"])
        # semua sesi lama harus login ulang
        revoke_all_tokens(request.user)
        return Response({"detail": "Password diubah. Silakan login kembali."})


class MeView(generics.RetrieveUpdateAPIView):
    http_method_names = ["get", "patch", "head", "options"]

    def get_object(self):
        return self.request.user

    def get_serializer_class(self):
        return ProfileUpdateSerializer if self.request.method == "PATCH" else UserSerializer

    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(self.get_object(), data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(UserSerializer(user, context={"request": request}).data)


class UserPreferenceView(generics.RetrieveUpdateAPIView):
    serializer_class = UserPreferenceSerializer
    http_method_names = ["get", "patch", "head", "options"]

    def get_object(self):
        return UserPreference.objects.get_or_create(user=self.request.user)[0]


class VetFilter(django_filters.FilterSet):
    status = django_filters.CharFilter(field_name="verification_status")


class AdminReasonSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=1000)


class AdminNoteSerializer(serializers.Serializer):
    note = serializers.CharField(max_length=1000)


class AdminVetViewSet(viewsets.ReadOnlyModelViewSet):
    """Antrean verifikasi: hanya dokter yang sudah mengirim berkas."""

    queryset = VetProfile.objects.filter(submitted_at__isnull=False).select_related("user").order_by("submitted_at")
    serializer_class = AdminVetSerializer
    permission_classes = [IsAdmin]
    filterset_class = VetFilter

    def _transition(self, allowed_from, new_status, **fields):
        vet = self.get_object()
        if vet.verification_status not in allowed_from:
            raise BadRequest("Transisi status tidak valid.")
        vet.verification_status = new_status
        for k, v in fields.items():
            setattr(vet, k, v)
        vet.save(update_fields=["verification_status", *fields])
        log_activity(self.request.user, f"vet_{new_status}", f"Status dokter {vet.user.full_name} -> {new_status}", vet.id)
        notify(
            vet.user,
            "Status Verifikasi Dokter",
            f"Status verifikasi akun Anda diperbarui menjadi: {new_status}.",
            "vet_verification",
        )
        return Response(self.get_serializer(vet).data)

    @extend_schema(request=None, responses=AdminVetSerializer)
    @action(detail=True, methods=["post"])
    def verify(self, request, pk=None):
        vet = self.get_object()
        if vet.user.role == "peternak":
            vet.user.role = "dokter"
            vet.user.save(update_fields=["role"])
        return self._transition({"pending"}, "verified", rejection_reason="", revision_note="")

    @extend_schema(request=AdminReasonSerializer, responses=AdminVetSerializer)
    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        reason = self._body(AdminReasonSerializer)["reason"]
        return self._transition({"pending", "revision", "verified"}, "rejected", rejection_reason=reason)

    @extend_schema(request=AdminNoteSerializer, responses=AdminVetSerializer)
    @action(detail=True, methods=["post"], url_path="request-revision")
    def request_revision(self, request, pk=None):
        note = self._body(AdminNoteSerializer)["note"]
        return self._transition({"pending"}, "revision", revision_note=note, rejection_reason="")

    @extend_schema(responses={(200, "application/octet-stream"): OpenApiTypes.BINARY})
    @action(detail=True, methods=["get"], url_path=r"documents/(?P<kind>str|sip|diploma)")
    def document(self, request, pk=None, kind=None):
        f = getattr(self.get_object(), f"{kind}_file")
        if not f:
            raise NotFound("Berkas belum diunggah.")
        return FileResponse(f.open("rb"), as_attachment=True)

    def _body(self, serializer_class):
        s = serializer_class(data=self.request.data)
        s.is_valid(raise_exception=True)
        return s.validated_data


class VetVerificationView(APIView):
    """Dokter atau peternak yang mendaftar dokter melihat dan mengirim berkas verifikasi."""

    permission_classes = [IsAuthenticated]

    @extend_schema(responses=VetProfileSerializer)
    def get(self, request):
        profile = VetProfile.objects.filter(user=request.user).first()
        if not profile:
            if request.user.role == "dokter":
                profile = VetProfile.objects.create(user=request.user)
            else:
                return Response(
                    {
                        "str_number": "",
                        "sip_number": "",
                        "verification_status": "pending",
                        "rejection_reason": "",
                        "revision_note": "",
                        "submitted_at": None,
                        "documents": [],
                    }
                )
        return Response(VetProfileSerializer(profile).data)

    @extend_schema(request=VetVerificationSerializer, responses=VetProfileSerializer)
    def post(self, request):
        if request.user.role not in ("peternak", "dokter"):
            raise BadRequest("Hanya peternak atau dokter yang dapat mengajukan verifikasi dokter.")
        profile, _ = VetProfile.objects.get_or_create(user=request.user)
        if profile.verification_status == "verified":
            raise BadRequest("Akun sudah terverifikasi.")
        serializer = VetVerificationSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(VetProfileSerializer(profile).data)


class VetListFilter(django_filters.FilterSet):
    specialization = django_filters.CharFilter(lookup_expr="icontains")
    is_online = django_filters.BooleanFilter()


class VetListView(generics.ListAPIView):
    queryset = (
        VetProfile.objects.filter(verification_status="verified")
        .select_related("user", "clinic")
        .annotate(
            avg_rating=Avg("user__vet_reviews__rating"),
            consultation_count=Count(
                "user__vet_consultations",
                filter=Q(user__vet_consultations__status="selesai"),
                distinct=True,
            ),
        )
        .order_by("user__full_name")
    )
    serializer_class = VetListSerializer
    permission_classes = [IsPeternak]
    filterset_class = VetListFilter

    def get_serializer_context(self):
        return {**super().get_serializer_context(), "default_fee": AppSettings.load().tarif}


class VetEarningsView(APIView):
    """Rekap pendapatan dokter: total kotor, komisi bersih, saldo belum/sudah cair, dan riwayat."""

    permission_classes = [IsDokter]

    @extend_schema(responses={200: None})
    def get(self, request):
        qs = Payment.objects.filter(consultation__vet=request.user).select_related("consultation__user")
        paid = qs.filter(status="paid")
        gross = paid.aggregate(t=Sum("amount"))["t"] or Decimal("0")
        net = paid.aggregate(t=Sum("vet_commission"))["t"] or Decimal("0")
        pending = paid.filter(is_disbursed=False).aggregate(t=Sum("vet_commission"))["t"] or Decimal("0")
        disbursed = paid.filter(is_disbursed=True).aggregate(t=Sum("vet_commission"))["t"] or Decimal("0")
        daily = [
            {
                "date": str(r["d"]),
                "gross": float(r["gross"]),
                "net_commission": float(r["net"]),
                "count": r["c"],
            }
            for r in paid.annotate(d=TruncDate("paid_at"))
            .values("d")
            .annotate(gross=Sum("amount"), net=Sum("vet_commission"), c=Count("id"))
            .order_by("-d")[:30]
        ]
        history = [
            {
                "id": str(p.id),
                "order_id": p.order_id,
                "consultation_id": str(p.consultation_id),
                "farmer_name": p.consultation.user.full_name,
                "amount": float(p.amount),
                "vet_commission": float(p.vet_commission),
                "status": p.status,
                "is_disbursed": p.is_disbursed,
                "paid_at": p.paid_at,
                "disbursed_at": p.disbursed_at,
            }
            for p in qs.order_by("-created_at")[:50]
        ]
        return Response(
            {
                "gross_total": float(gross),
                "net_commission": float(net),
                "pending_disbursement": float(pending),
                "disbursed_total": float(disbursed),
                "daily": daily,
                "history": history,
            }
        )


class AdminUserViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    queryset = User.objects.annotate(animals_count=Count("animals", distinct=True)).order_by("-created_at")
    permission_classes = [IsAdmin]
    filter_backends = [django_filters.rest_framework.DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ["role", "is_active", "email_verified"]
    search_fields = ["username", "full_name", "email"]

    def get_serializer_class(self):
        return UserActiveSerializer if self.action in ("suspend", "activate") else UserSerializer

    def _set_active(self, active):
        user = self.get_object()
        if user == self.request.user:
            raise BadRequest("Tidak bisa mengubah status akun sendiri.")
        user.is_active = active
        user.save(update_fields=["is_active"])
        kind = "user_activated" if active else "user_suspended"
        log_activity(self.request.user, kind, f"Akun {user.email} {'diaktifkan' if active else 'ditangguhkan'}", user.id)
        return Response({"id": str(user.id), "is_active": user.is_active})

    @extend_schema(request=None)
    @action(detail=True, methods=["post"])
    def suspend(self, request, pk=None):
        return self._set_active(False)

    @extend_schema(request=None)
    @action(detail=True, methods=["post"])
    def activate(self, request, pk=None):
        return self._set_active(True)
