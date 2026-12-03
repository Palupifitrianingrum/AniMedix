from decimal import Decimal

from django.http import FileResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from accounts.permissions import IsPeternak
from config.exceptions import BadRequest
from core.models import AppSettings
from livestock.models import Animal, resolve_or_create_animal

from .llm import analyze_scan
from .ml import MLUnavailable, predict_image
from .models import DetectionResult, Disease, MedicalRecord, Scan
from .serializers import ScanCreateSerializer, ScanResultSerializer


class ScanViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    serializer_class = ScanResultSerializer
    permission_classes = [IsPeternak]
    throttle_scope = "scan"

    def get_throttles(self):
        return [ScopedRateThrottle()] if self.action == "create" else []

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Scan.objects.none()
        qs = Scan.objects.select_related("animal", "user").prefetch_related("results")
        if self.request.user.role == "admin":
            return qs
        return qs.filter(user=self.request.user)

    def get_permissions(self):
        if self.action in ("retrieve", "image"):
            return super().get_permissions() if self.request.user.is_authenticated and self.request.user.role != "admin" else []
        return super().get_permissions()

    @extend_schema(request=ScanCreateSerializer, responses={201: ScanResultSerializer})
    def create(self, request):
        s = ScanCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        v = s.validated_data

        try:
            animal, animal_created = resolve_or_create_animal(
                request.user, v["species"], v.get("animal"), v.get("animal_name", "")
            )
        except Animal.DoesNotExist:
            raise BadRequest("Ternak tidak ditemukan.")

        img = v["image"]
        image_bytes = img.read()
        img.seek(0)

        scan = Scan.objects.create(
            user=request.user,
            animal=animal,
            species=v["species"],
            image=img,
            symptoms_text=v["symptoms_text"],
            health_metrics=v.get("health_metrics") or {},
            region=v.get("region") or "",
            status="processing",
        )

        try:
            cv_result = predict_image(v["species"], image_bytes, img.name)
        except MLUnavailable as exc:
            scan.status = "failed"
            scan.save(update_fields=["status"])
            return Response({"detail": str(exc), "errors": None}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        diseases = {d.code: d for d in Disease.objects.all()}
        ai_analysis, ai_model, ai_status = analyze_scan(
            species=v["species"],
            image_bytes=image_bytes,
            symptoms_text=v["symptoms_text"],
            health_metrics=scan.health_metrics,
            cv_result=cv_result,
            diseases=diseases,
        )

        code = ai_analysis.get("disease_code", "tidak_pasti")
        disease = diseases.get(code)
        raw_conf = ai_analysis.get("confidence") or (cv_result["confidence"] if cv_result else 50)
        confidence = Decimal(str(round(float(raw_conf), 2)))

        min_conf = AppSettings.load().ai_min_confidence
        disagree = bool(cv_result and code not in (cv_result["label"], "tidak_pasti"))
        needs_review = float(confidence) < min_conf or disagree

        det = DetectionResult.objects.create(
            scan=scan,
            disease=disease,
            confidence_score=confidence,
            cv_label=cv_result["label"] if cv_result else "",
            cv_probs=cv_result["probs"] if cv_result else {},
            ai_analysis=ai_analysis,
            ai_model=ai_model,
            ai_status=ai_status,
        )
        scan.status = "done"
        scan.needs_review = needs_review
        scan.save(update_fields=["status", "needs_review"])

        MedicalRecord.objects.create(
            animal=animal,
            disease=disease,
            detection_result=det,
            notes=ai_analysis.get("summary", "") or v["symptoms_text"],
            status="sembuh" if (disease and disease.code == "healthy") else "aktif",
        )

        return Response(
            ScanResultSerializer(scan, context={"request": request, "animal_created": animal_created}).data,
            status=status.HTTP_201_CREATED,
        )

    @extend_schema(responses={(200, "application/octet-stream"): OpenApiTypes.BINARY})
    @action(detail=True, methods=["get"])
    def image(self, request, pk=None):
        scan = self.get_object()
        if scan.user_id != request.user.id and request.user.role != "admin":
            raise PermissionDenied()
        if not scan.image:
            raise NotFound("Foto belum tersedia.")
        return FileResponse(scan.image.open("rb"))
