import math

from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, viewsets
from rest_framework.permissions import AllowAny

from accounts.permissions import IsAdmin
from config.exceptions import BadRequest

from .models import Clinic
from .serializers import ClinicSerializer


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


class ClinicViewSet(viewsets.ModelViewSet):
    queryset = Clinic.objects.all()
    serializer_class = ClinicSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ["province", "regency", "district"]
    search_fields = ["name", "address"]

    def get_permissions(self):
        return [AllowAny()] if self.action in ("list", "retrieve") else [IsAdmin()]

    def list(self, request, *args, **kwargs):
        qs = self.filter_queryset(self.get_queryset())
        lat_s, lng_s = request.query_params.get("lat"), request.query_params.get("lng")
        if lat_s is not None or lng_s is not None:
            try:
                lat, lng = float(lat_s), float(lng_s)
                radius = float(request.query_params["radius_km"]) if "radius_km" in request.query_params else None
            except (TypeError, ValueError):
                raise BadRequest("Parameter lat, lng, dan radius_km harus berupa angka.")
            items = list(qs)
            for c in items:
                c.distance_km = round(haversine_km(lat, lng, float(c.latitude), float(c.longitude)), 2)
            if radius is not None:
                items = [c for c in items if c.distance_km <= radius]
            items.sort(key=lambda c: c.distance_km)
            qs = items

        page = self.paginate_queryset(qs)
        if page is not None:
            return self.get_paginated_response(self.get_serializer(page, many=True).data)
        return self.get_serializer(qs, many=True).data
