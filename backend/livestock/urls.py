from rest_framework.routers import SimpleRouter

from .views import AnimalViewSet

router = SimpleRouter()
router.register("", AnimalViewSet, basename="animals")

urlpatterns = router.urls
