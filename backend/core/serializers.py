from rest_framework import serializers

from .models import AppSettings


class PublicSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = AppSettings
        fields = ["tarif", "session_minutes", "payment_minutes"]
        read_only_fields = fields


class AdminSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = AppSettings
        exclude = ["id"]
