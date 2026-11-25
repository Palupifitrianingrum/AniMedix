from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from . import views

auth_patterns = [
    path("register/", views.RegisterView.as_view()),
    path("login/", views.LoginView.as_view()),
    path("token/refresh/", TokenRefreshView.as_view()),
    path("logout/", views.LogoutView.as_view()),
]
user_patterns = [path("me/", views.MeView.as_view())]
