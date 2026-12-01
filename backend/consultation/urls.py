from django.urls import path
from rest_framework.routers import SimpleRouter

from . import views

router = SimpleRouter()
router.register("", views.ConsultationViewSet, basename="consultations")

urlpatterns = router.urls
payment_patterns = [
    path("midtrans/webhook/", views.MidtransWebhookView.as_view()),
    path("<uuid:pk>/disburse/", views.AdminPaymentDisburseView.as_view()),
]
