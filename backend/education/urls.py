from rest_framework.routers import SimpleRouter

from .views import EducationArticleViewSet

router = SimpleRouter()
router.register("", EducationArticleViewSet, basename="education")
urlpatterns = router.urls
