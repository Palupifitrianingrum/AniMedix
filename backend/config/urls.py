"""
URL configuration for config project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.1/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from accounts.urls import admin_patterns, auth_patterns, user_patterns, vet_patterns
from activity.urls import admin_patterns as activity_admin_patterns, notification_patterns
from consultation.urls import payment_patterns
from core.urls import admin_patterns as settings_admin_patterns, public_patterns as settings_public_patterns

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/auth/', include(auth_patterns)),
    path('api/admin/', include(admin_patterns)),
    path('api/admin/', include(activity_admin_patterns)),
    path('api/admin/settings/', include(settings_admin_patterns)),
    path('api/settings/', include(settings_public_patterns)),
    path('api/config/', include(settings_public_patterns)),
    path('api/vets/', include(vet_patterns)),
    path('api/users/', include(user_patterns)),
    path('api/animals/', include('livestock.urls')),
    path('api/scans/', include('scanning.urls')),
    path('api/consultations/', include('consultation.urls')),
    path('api/payments/', include(payment_patterns)),
    path('api/notifications/', include(notification_patterns)),
    path('api/clinics/', include('clinics.urls')),
    path('api/community/', include('community.urls')),
    path('api/education/', include('education.urls')),
]

if settings.API_DOCS_ENABLED:
    urlpatterns += [
        path('api/schema/', SpectacularAPIView.as_view(), name='schema'),
        path('api/docs/', SpectacularSwaggerView.as_view(url_name='schema')),
    ]

if settings.DEBUG:  # produksi: sajikan media lewat storage/CDN
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
