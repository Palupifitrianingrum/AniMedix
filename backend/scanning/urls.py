from rest_framework.routers import SimpleRouter

from .views import ScanViewSet

router = SimpleRouter()
router.register("", ScanViewSet, basename="scans")
urlpatterns = router.urls
