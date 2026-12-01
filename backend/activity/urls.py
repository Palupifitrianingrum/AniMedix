from django.urls import path
from rest_framework.routers import SimpleRouter

from . import views

_admin = SimpleRouter()
_admin.register("scans", views.AdminScanViewSet, basename="admin-scans")

admin_patterns = [
    path("transactions/", views.AdminTransactionListView.as_view()),
    *_admin.urls,
]
