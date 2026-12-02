from django.contrib import admin

from .models import CommunityAIQuery, CommunityComment, CommunityPost, PostLike, SavedPost

admin.site.register(CommunityPost)
admin.site.register(CommunityComment)
admin.site.register(PostLike)
admin.site.register(SavedPost)
admin.site.register(CommunityAIQuery)
