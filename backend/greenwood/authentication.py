"""The Authentication application function.

Realizes the Authentication application service on top of Django Auth
(``django.contrib.auth`` and Django's session framework) for the Greenwood
Admin application component.

Scoped authority follows the business roles modelled for Greenwood Elementary:
- Principal: assigned School administration (and may use every function).
- Clerk: assigned Student Registration and Student Transfer (and read access
  to the school reference data those processes need).

Authentication events and authorization denials are recorded in an audit
trail (Audit Trail Compliance).
"""
import logging
from functools import wraps
import os

from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import Group
from django.http import JsonResponse

from .models import AuditEvent

logger = logging.getLogger("greenwood.authentication")

ROLE_PRINCIPAL = "Principal"
ROLE_CLERK = "Clerk"
ROLE_GROUPS = (ROLE_PRINCIPAL, ROLE_CLERK)

AUDIT_LOGIN = "login"
AUDIT_LOGIN_FAILED = "login_failed"
AUDIT_LOGOUT = "logout"
AUDIT_ACCESS_DENIED = "access_denied"


class AuthenticationError(Exception):
    def __init__(self, message, errors=None, status=401):
        super().__init__(message)
        self.message = message
        self.errors = errors or {}
        self.status = status


def client_ip(request):
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "")
    if forwarded:
        return forwarded.split(",")[0].strip() or None
    return request.META.get("REMOTE_ADDR") or None


def record_audit(request, action, success=True, user=None, detail="", scope="authentication", username=""):
    recorded_username = username
    if user is not None and getattr(user, "username", ""):
        recorded_username = user.username
    elif request.user.is_authenticated:
        recorded_username = request.user.username

    AuditEvent.objects.create(
        user=user if (user is not None and user.pk) else (
            request.user if request.user.is_authenticated else None
        ),
        username=recorded_username[:150],
        action=action,
        scope=scope,
        success=success,
        detail=str(detail or "")[:2000],
        ip_address=client_ip(request),
    )


def default_principal_username():
    return os.environ.get("GREENWOOD_PRINCIPAL_USERNAME", "principal")


def default_principal_password():
    return os.environ.get("GREENWOOD_PRINCIPAL_PASSWORD", "principal123")


def default_clerk_username():
    return os.environ.get("GREENWOOD_CLERK_USERNAME", "clerk")


def default_clerk_password():
    return os.environ.get("GREENWOOD_CLERK_PASSWORD", "clerk1234")


def ensure_role_groups():
    groups = {}
    for name in ROLE_GROUPS:
        groups[name], _ = Group.objects.get_or_create(name=name)
    return groups


def roles_for_user(user):
    if not user.is_authenticated:
        return []
    names = list(user.groups.values_list("name", flat=True))
    ordered = [name for name in ROLE_GROUPS if name in names]
    ordered.extend(sorted(name for name in names if name not in ROLE_GROUPS))
    return ordered


def is_principal(user):
    """Principal authority: superusers, staff, or members of the Principal role."""
    if not user.is_authenticated or not user.is_active:
        return False
    if user.is_superuser or user.is_staff:
        return True
    return user.groups.filter(name=ROLE_PRINCIPAL).exists()


def serialize_user(user):
    roles = roles_for_user(user)
    principal = is_principal(user)
    return {
        "id": user.pk,
        "username": user.username,
        "full_name": user.get_full_name() or user.username,
        "is_staff": user.is_staff,
        "is_superuser": user.is_superuser,
        "role": ROLE_PRINCIPAL if principal else ROLE_CLERK,
        "roles": roles or [ROLE_CLERK],
        "is_principal": principal,
    }


def authenticate_credentials(request, data):
    """Authenticate username/password credentials against Django Auth."""
    username = str(data.get("username", "") or "").strip()
    password = str(data.get("password", "") or "")
    if not username or not password:
        errors = {}
        if not username:
            errors["username"] = "Username is required."
        if not password:
            errors["password"] = "Password is required."
        raise AuthenticationError("Enter your username and password.", errors, status=400)

    user = authenticate(request, username=username, password=password)
    if user is None or not user.is_active:
        record_audit(
            request,
            AUDIT_LOGIN_FAILED,
            success=False,
            username=username,
            detail=f"Failed sign-in attempt for username '{username}'.",
        )
        logger.warning("Failed authentication for username=%s", username)
        raise AuthenticationError("Invalid username or password.")

    login(request, user)
    record_audit(request, AUDIT_LOGIN, success=True, user=user, detail="Signed in.")
    logger.info("User signed in: %s", user.username)
    return user


def logout_user(request):
    username = request.user.username if request.user.is_authenticated else None
    logout(request)
    if username:
        AuditEvent.objects.create(
            user=None,
            username=username,
            action=AUDIT_LOGOUT,
            scope="authentication",
            success=True,
            detail="Signed out.",
            ip_address=client_ip(request),
        )
        logger.info("User signed out: %s", username)


def _unauthorized(message="Authentication is required to access Greenwood Admin."):
    return JsonResponse(
        {"error": message, "errors": {}, "login_url": "/accounts/login/"},
        status=401,
    )


def _forbidden(message="You do not have permission to perform this action."):
    return JsonResponse({"error": message, "errors": {}}, status=403)


def require_authentication(view_func):
    """Require an active, authenticated Django Auth session for an API view."""

    @wraps(view_func)
    def wrapper(request, *args, **kwargs):
        if not request.user.is_authenticated:
            return _unauthorized()
        if not request.user.is_active:
            logout(request)
            return _unauthorized("This account is inactive.")
        return view_func(request, *args, **kwargs)

    return wrapper


def require_principal(view_func):
    """Require Principal authority (School administration) for an API view."""

    @require_authentication
    @wraps(view_func)
    def wrapper(request, *args, **kwargs):
        if not is_principal(request.user):
            record_audit(
                request,
                AUDIT_ACCESS_DENIED,
                success=False,
                scope="administration",
                detail=f"Denied {request.method} {request.path} (Principal role required).",
            )
            return _forbidden(
                "Only the Principal can make school administration changes."
            )
        return view_func(request, *args, **kwargs)

    return wrapper
