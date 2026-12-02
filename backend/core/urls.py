from django.urls import path

from . import views

public_patterns = [path("", views.PublicSettingsView.as_view())]
admin_patterns = [path("", views.AdminSettingsView.as_view())]
