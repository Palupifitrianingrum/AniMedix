from django.contrib import admin

from .models import User, VetProfile

admin.site.register(User)


@admin.register(VetProfile)
class VetProfileAdmin(admin.ModelAdmin):
    list_display = ["user", "str_number", "sip_number", "verification_status"]
    list_filter = ["verification_status"]
