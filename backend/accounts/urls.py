from django.urls import path
from rest_framework.routers import SimpleRouter
from rest_framework_simplejwt.views import TokenRefreshView

from . import views

auth_patterns = [
    path("register/", views.RegisterView.as_view()),
    path("verify-email/", views.VerifyEmailView.as_view()),
    path("resend-otp/", views.ResendOTPView.as_view()),
    path("forgot-password/", views.ForgotPasswordView.as_view()),
    path("reset-password/", views.ResetPasswordView.as_view()),
    path("login/", views.LoginView.as_view()),
    path("token/refresh/", TokenRefreshView.as_view()),
    path("logout/", views.LogoutView.as_view()),
]
user_patterns = [
    path("me/", views.MeView.as_view()),
    path("me/password/", views.PasswordChangeView.as_view()),
    path("me/preferences/", views.UserPreferenceView.as_view()),
]

_admin = SimpleRouter()
_admin.register("vets", views.AdminVetViewSet, basename="admin-vets")
_admin.register("users", views.AdminUserViewSet, basename="admin-users")
admin_patterns = _admin.urls
vet_patterns = [
    path("", views.VetListView.as_view()),
    path("me/verification/", views.VetVerificationView.as_view()),
    path("me/earnings/", views.VetEarningsView.as_view()),
]
