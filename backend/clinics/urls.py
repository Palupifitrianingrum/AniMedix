from rest_framework.routers import SimpleRouter

from .views import ClinicViewSet

router = SimpleRouter()
router.register("", ClinicViewSet, basename="clinics")
urlpatterns = router.urls
