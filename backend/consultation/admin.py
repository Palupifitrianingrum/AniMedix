from django.contrib import admin

from .models import ChatMessage, Consultation, Payment, VetReview

admin.site.register(Consultation)
admin.site.register(ChatMessage)
admin.site.register(Payment)
admin.site.register(VetReview)
