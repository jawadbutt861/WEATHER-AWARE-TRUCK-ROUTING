"""Root URL configuration: everything lives under /api/routing/."""
from django.contrib import admin
from django.urls import path, include

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/routing/", include("routing.urls")),
]
