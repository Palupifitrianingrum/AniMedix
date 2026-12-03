from django.db.models import OuterRef, Subquery
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema
from rest_framework import filters, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from accounts.permissions import IsOwner, IsPeternak
from consultation.models import Consultation
from scanning.models import MedicalRecord, Scan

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
        qs = Animal.objects.annotate(
            latest_status=Subquery(
                MedicalRecord.objects.filter(animal=OuterRef("pk")).order_by("-recorded_at").values("status")[:1]
            )
        )
        return qs.filter(user=self.request.user) if self.action == "list" else qs

    def get_permissions(self):
        if self.action in ("history", "medical_records"):
            return [IsAuthenticated()]
        return super().get_permissions()

    @extend_schema(responses={200: None})
    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        animal = self.get_object()
        is_owner = animal.user_id == request.user.id
        is_assigned_vet = Consultation.objects.filter(animal=animal, vet=request.user).exists()
        if not (is_owner or is_assigned_vet):
            raise PermissionDenied()
        records = [
            {
                "id": str(r.id),
                "disease": r.disease.name if r.disease else None,
                "status": r.status,
                "notes": r.notes,
                "scan_id": str(r.detection_result.scan_id) if r.detection_result else None,
                "consultation_id": str(r.consultation_id) if r.consultation_id else None,
                "recorded_at": r.recorded_at,
            }
            for r in MedicalRecord.objects.filter(animal=animal).select_related("disease", "detection_result")
        ]
        scans = [
            {"id": str(s.id), "status": s.status, "needs_review": s.needs_review, "scanned_at": s.scanned_at}
            for s in Scan.objects.filter(animal=animal)
        ]
        consultations = [
            {"id": str(c.id), "vet": c.vet.full_name, "status": c.status, "created_at": c.created_at}
            for c in Consultation.objects.filter(animal=animal).select_related("vet")
        ]
        return Response({"medical_records": records, "scans": scans, "consultations": consultations})

    @extend_schema(responses={200: None})
    @action(detail=True, methods=["get"], url_path="medical-records")
    def medical_records(self, request, pk=None):
        return self.history(request, pk=pk)
