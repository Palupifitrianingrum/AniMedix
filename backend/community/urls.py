from django.urls import path
from rest_framework.routers import SimpleRouter

from . import views

router = SimpleRouter()
router.register("posts", views.CommunityPostViewSet, basename="community-posts")

urlpatterns = [
    path("archive/", views.ArchiveListView.as_view()),
    *router.urls,
]
