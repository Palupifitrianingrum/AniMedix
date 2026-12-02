from django.urls import path
from rest_framework.routers import SimpleRouter

from . import views

_admin = SimpleRouter()
_admin.register("scans", views.AdminScanViewSet, basename="admin-scans")

_notif = SimpleRouter()
_notif.register("", views.NotificationViewSet, basename="notifications")

admin_patterns = [
    path("transactions/", views.AdminTransactionListView.as_view()),
    path("alerts/", views.AdminRegionAlertView.as_view()),
    path("alerts/notify/", views.AdminRegionNotifyView.as_view()),
    path("stats/", views.AdminStatsView.as_view()),
    path("logs/", views.AdminLogListView.as_view()),
    *_admin.urls,
]

notification_patterns = _notif.urls
