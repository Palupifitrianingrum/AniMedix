import django_filters
from rest_framework import generics, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from .models import VetProfile
from .permissions import IsAdmin, IsPeternak
from .serializers import AdminVetSerializer, LoginSerializer, VetListSerializer, ProfileUpdateSerializer, RegisterSerializer, UserSerializer


class RegisterView(generics.CreateAPIView):
    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "register"

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        refresh = RefreshToken.for_user(user)
        return Response(
            {"access": str(refresh.access_token), "refresh": str(refresh), "user": UserSerializer(user).data},
            status=status.HTTP_201_CREATED,
        )


class LoginView(TokenObtainPairView):
    serializer_class = LoginSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"


class LogoutView(APIView):
    def post(self, request):
        try:
            RefreshToken(request.data.get("refresh", "")).blacklist()
        except TokenError:
            return Response({"refresh": ["Token tidak valid."]}, status=status.HTTP_400_BAD_REQUEST)
        return Response(status=status.HTTP_205_RESET_CONTENT)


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
        return Response(UserSerializer(user).data)


class VetFilter(django_filters.FilterSet):
    status = django_filters.CharFilter(field_name="verification_status")


class AdminVetViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = VetProfile.objects.select_related("user").order_by("created_at")
    serializer_class = AdminVetSerializer
    permission_classes = [IsAdmin]
    filterset_class = VetFilter

    def _set(self, new_status):
        vet = self.get_object()
        vet.verification_status = new_status
        vet.save(update_fields=["verification_status"])
        return Response(self.get_serializer(vet).data)

    @action(detail=True, methods=["post"])
    def verify(self, request, pk=None):
        return self._set("verified")

    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        return self._set("rejected")


class VetListFilter(django_filters.FilterSet):
    specialization = django_filters.CharFilter(lookup_expr="icontains")


class VetListView(generics.ListAPIView):
    queryset = VetProfile.objects.filter(verification_status="verified").select_related("user").order_by(
        "user__full_name"
    )
    serializer_class = VetListSerializer
    permission_classes = [IsPeternak]
    filterset_class = VetListFilter
