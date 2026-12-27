"""Views exposing the Authentication application service.

The service is realized by Django Auth: session authentication, Django's
``AuthenticationForm`` for browser sign-in, JSON session endpoints for the
WebUI, and role-based scoped authority (Principal vs Clerk).
"""
from django.contrib.auth import update_session_auth_hash
from django.contrib.auth.forms import PasswordChangeForm
from django.contrib.auth.views import LoginView
from django.forms.utils import ErrorList
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.urls import reverse
from django.utils.decorators import method_decorator
from django.utils.http import url_has_allowed_host_and_scheme
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_http_methods

from . import authentication
from .models import AuditEvent
from .registration import RegistrationError
from .views import _json_body


def _error_response(exc, status=400):
    return JsonResponse(
        {"error": exc.message, "errors": exc.errors},
        status=status,
    )


class GreenwoodLoginView(LoginView):
    template_name = "registration/login.html"
    redirect_authenticated_user = True

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        context["principal_username"] = authentication.default_principal_username()
        context["principal_password"] = authentication.default_principal_password()
        context["clerk_username"] = authentication.default_clerk_username()
        context["clerk_password"] = authentication.default_clerk_password()
        return context


greenwood_login = never_cache(GreenwoodLoginView.as_view())


@never_cache
@ensure_csrf_cookie
@require_http_methods(["POST"])
def auth_login_view(request):
    try:
        data = _json_body(request)
    except RegistrationError as exc:
        return _error_response(exc)

    try:
        user = authentication.authenticate_credentials(request, data)
    except authentication.AuthenticationError as exc:
        return _error_response(exc, status=exc.status)

    return JsonResponse(
        {
            "message": "Signed in.",
            "user": authentication.serialize_user(user),
            "redirect": _safe_next_url(request, data),
        }
    )


@never_cache
@require_http_methods(["POST"])
def auth_logout_view(request):
    authentication.logout_user(request)
    # Renew the CSRF token so the next sign-in POST carries a fresh token.
    response = JsonResponse({"message": "Signed out."})
    token = get_token(request)
    response.set_cookie("csrftoken", token, path="/")
    return response


@never_cache
@ensure_csrf_cookie
@require_http_methods(["GET"])
def auth_me_view(request):
    if not request.user.is_authenticated:
        return JsonResponse(
            {
                "authenticated": False,
                "user": None,
                "login_url": reverse("login"),
            }
        )
    return JsonResponse(
        {
            "authenticated": True,
            "user": authentication.serialize_user(request.user),
        }
    )


@never_cache
@require_http_methods(["POST"])
def auth_password_view(request):
    if not request.user.is_authenticated:
        return authentication._unauthorized()

    data = _json_body_safe(request)
    if data is None:
        return _error_response(RegistrationError("Invalid JSON request body."))

    form = PasswordChangeForm(
        request.user,
        {
            "old_password": data.get("old_password", ""),
            "new_password1": data.get("new_password", data.get("new_password1", "")),
            "new_password2": data.get(
                "new_password_confirm",
                data.get("new_password2", data.get("new_password", "")),
            ),
        },
    )
    if not form.is_valid():
        errors = {field: _form_errors(form, field) for field in form.errors}
        errors.pop("__all__", None) if len(errors) > 1 else None
        message = (
            errors.get("__all__")
            if len(form.errors) == 1 and "__all__" in form.errors
            else "Please correct the highlighted fields."
        )
        return JsonResponse(
            {"error": message, "errors": errors},
            status=400,
        )
    user = form.save()
    update_session_auth_hash(request, user)
    authentication.record_audit(
        request,
        "password_changed",
        success=True,
        detail="Changed own password.",
    )
    return JsonResponse({"message": "Password updated.", "user": authentication.serialize_user(user)})


def _form_errors(form, field):
    value = form.errors[field]
    if isinstance(value, ErrorList):
        return " ".join(str(item) for item in value)
    return str(value)


def _json_body_safe(request):
    try:
        return _json_body(request)
    except RegistrationError:
        return None


def _safe_next_url(request, data):
    candidate = data.get("next") or request.GET.get("next") or "/"
    if url_has_allowed_host_and_scheme(
        url=candidate,
        allowed_hosts={request.get_host()},
        require_https=request.is_secure(),
    ):
        return candidate
    return "/"


@require_http_methods(["GET"])
def audit_events_view(request):
    if not request.user.is_authenticated:
        return authentication._unauthorized()
    if not authentication.is_principal(request.user):
        return authentication._forbidden("Only the Principal can view the audit trail.")

    events = AuditEvent.objects.select_related("user").all()[:100]
    return JsonResponse(
        {
            "events": [
                {
                    "id": event.pk,
                    "username": event.username,
                    "action": event.action,
                    "scope": event.scope,
                    "success": event.success,
                    "detail": event.detail,
                    "ip_address": event.ip_address,
                    "created_at": event.created_at.isoformat(),
                }
                for event in events
            ]
        }
    )
