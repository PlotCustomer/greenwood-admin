from django.contrib import admin
from django.contrib.auth import views as auth_views
from django.urls import include, path

from greenwood import auth_views as greenwood_auth

urlpatterns = [
    path("admin/", admin.site.urls),
    path("accounts/login/", greenwood_auth.greenwood_login, name="login"),
    path("accounts/logout/", auth_views.LogoutView.as_view(next_page="/accounts/login/"), name="logout"),
    path("", include("greenwood.urls")),
]
