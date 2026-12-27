"""Tests for the Authentication application function and service.

Covers Django Auth session login/logout, CSRF-protected JSON auth endpoints,
the WebUI authentication flow, scoped authority (Principal vs Clerk), and
audit trail recording.
"""
import json

from django.contrib.auth.models import Group, User
from django.middleware.csrf import _get_new_csrf_string, _mask_cipher_secret
from django.test import TestCase

from . import authentication
from .models import AuditEvent, Class, Grade


class AuthenticationServiceTests(TestCase):
    def post_json(self, path, payload, client=None):
        client = client or self.client
        return client.post(path, data=json.dumps(payload), content_type="application/json")

    def test_index_and_protected_api_redirect_or_401_anonymous(self):
        home = self.client.get("/")
        self.assertEqual(home.status_code, 302)
        self.assertIn("/accounts/login/", home["Location"])
        self.assertIn("next=/", home["Location"])

        api_resp = self.client.get("/api/students/")
        self.assertEqual(api_resp.status_code, 401)
        self.assertEqual(api_resp.json()["login_url"], "/accounts/login/")

        reg_resp = self.post_json(
            "/api/registration/",
            {"first_name": "A"},
        )
        self.assertEqual(reg_resp.status_code, 401)

    def test_health_is_public_for_monitoring(self):
        resp = self.client.get("/api/health/")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["status"], "ok")

    def test_login_page_renders_csrf_form(self):
        resp = self.client.get("/accounts/login/")
        self.assertEqual(resp.status_code, 200)
        self.assertIn('name="csrfmiddlewaretoken"', resp.content.decode())
        self.assertIn("csrftoken", self.client.cookies)

    def test_login_json_service_sets_session_and_me_endpoint(self):
        client = self.client_class(enforce_csrf_checks=True)
        # Obtain CSRF cookie via the login page (standard browser flow).
        page = client.get("/accounts/login/")
        self.assertEqual(page.status_code, 200)
        token = client.cookies["csrftoken"].value

        login_resp = client.post(
            "/api/auth/login/",
            data=json.dumps({"username": "principal", "password": "principal123"}),
            content_type="application/json",
            HTTP_X_CSRFTOKEN=token,
        )
        self.assertEqual(login_resp.status_code, 200)
        body = login_resp.json()
        self.assertTrue(body["user"]["is_principal"])
        self.assertEqual(body["user"]["role"], "Principal")
        self.assertIn("Principal", body["user"]["roles"])
        self.assertIn("sessionid", client.cookies)

        # The rotated CSRF cookie is accepted for authenticated POST requests.
        new_token = client.cookies["csrftoken"].value
        grade_resp = client.post(
            "/api/grades/",
            data=json.dumps({"name": "Grade 8", "max_capacity": 25}),
            content_type="application/json",
            HTTP_X_CSRFTOKEN=new_token,
        )
        self.assertEqual(grade_resp.status_code, 201)

        me = client.get("/api/auth/me/")
        self.assertEqual(me.status_code, 200)
        self.assertTrue(me.json()["authenticated"])
        self.assertEqual(me.json()["user"]["username"], "principal")

        students = client.get("/api/students/")
        self.assertEqual(students.status_code, 200)

    def test_login_rejects_invalid_credentials_and_records_audit(self):
        resp = self.post_json(
            "/api/auth/login/",
            {"username": "principal", "password": "wrong-password"},
        )
        self.assertEqual(resp.status_code, 401)
        self.assertIn("error", resp.json())

        audit = AuditEvent.objects.filter(action=authentication.AUDIT_LOGIN_FAILED).first()
        self.assertIsNotNone(audit)
        self.assertFalse(audit.success)
        self.assertEqual(audit.username, "principal")

    def test_login_requires_username_and_password_fields(self):
        resp = self.post_json("/api/auth/login/", {"username": "", "password": ""})
        self.assertEqual(resp.status_code, 400)
        self.assertIn("username", resp.json()["errors"])
        self.assertIn("password", resp.json()["errors"])

    def test_logout_clears_session_and_records_audit(self):
        user = User.objects.get(username="clerk")
        self.client.force_login(user)

        resp = self.client.post("/api/auth/logout/")
        self.assertEqual(resp.status_code, 200)
        me = self.client.get("/api/auth/me/")
        self.assertFalse(me.json()["authenticated"])
        self.assertIsNotNone(
            AuditEvent.objects.filter(action=authentication.AUDIT_LOGOUT, username="clerk").first()
        )

    def test_password_change_updates_django_auth_password(self):
        self.client.force_login(User.objects.get(username="clerk"))
        resp = self.post_json(
            "/api/auth/password/",
            {
                "old_password": "clerk1234",
                "new_password": "new-clerk-pass-9",
                "new_password_confirm": "new-clerk-pass-9",
            },
        )
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(self.client.session.get("_auth_user_id"))
        me = self.client.get("/api/auth/me/")
        self.assertTrue(me.json()["authenticated"])

        relogin = self.post_json(
            "/api/auth/login/",
            {"username": "clerk", "password": "new-clerk-pass-9"},
        )
        self.assertEqual(relogin.status_code, 200)

    def test_django_admin_login_via_standard_form(self):
        resp = self.client.post(
            "/accounts/login/",
            {"username": "principal", "password": "principal123", "next": "/"},
        )
        self.assertEqual(resp.status_code, 302)
        self.assertEqual(resp["Location"], "/")
        home = self.client.get("/")
        self.assertEqual(home.status_code, 200)


class ScopedAuthorityTests(TestCase):
    def setUp(self):
        self.grade = Grade.objects.create(name="Grade 1", max_capacity=30)
        self.school_class = Class.objects.create(name="1A", grade=self.grade)

    def post_json(self, path, payload):
        return self.client.post(path, data=json.dumps(payload), content_type="application/json")

    def student_payload(self):
        return {
            "first_name": "Ada",
            "last_name": "Lovelace",
            "date_of_birth": "2018-05-01",
            "guardian_name": "A. Lovelace",
            "guardian_email": "ada.parent@example.com",
            "guardian_phone": "555-0133",
            "class_assigned_id": self.school_class.pk,
        }

    def test_clerk_can_register_transfer_and_read_reference_data(self):
        clerk = User.objects.get(username="clerk")
        self.client.force_login(clerk)

        self.assertEqual(self.client.get("/api/classes/").status_code, 200)
        self.assertEqual(self.client.get("/api/grades/").status_code, 200)
        self.assertEqual(self.client.get("/api/students/").status_code, 200)
        self.assertEqual(self.client.get("/api/transfer/").status_code, 200)

        reg = self.post_json("/api/registration/", self.student_payload())
        self.assertEqual(reg.status_code, 201)
        student_id = reg.json()["student"]["id"]

        promoted = self.post_json("/api/transfer/leaving/", {"student_ids": [student_id]})
        self.assertEqual(promoted.status_code, 200)

    def test_clerk_cannot_perform_principal_school_administration(self):
        clerk = User.objects.get(username="clerk")
        self.client.force_login(clerk)

        # Teachers / year plans / audit trail require Principal.
        self.assertEqual(self.client.get("/api/teachers/").status_code, 403)
        self.assertEqual(self.client.get("/api/year-plans/").status_code, 403)
        self.assertEqual(self.client.get("/api/audit-events/").status_code, 403)
        self.assertEqual(
            self.post_json("/api/teachers/", {"first_name": "X", "last_name": "Y", "email": "x@y.test"}).status_code,
            403,
        )

        # Class / grade writes also belong to School administration (Principal).
        self.assertEqual(
            self.post_json("/api/grades/", {"name": "Grade 9", "max_capacity": 20}).status_code,
            403,
        )
        self.assertEqual(
            self.client.delete(f"/api/classes/{self.school_class.pk}/").status_code,
            403,
        )

        denied = AuditEvent.objects.filter(action=authentication.AUDIT_ACCESS_DENIED)
        self.assertGreater(denied.count(), 0)

    def test_principal_can_administer_teachers_classes_grades_and_view_audit(self):
        principal = User.objects.get(username="principal")
        self.client.force_login(principal)

        grade = self.post_json("/api/grades/", {"name": "Grade 7", "max_capacity": 28})
        self.assertEqual(grade.status_code, 201)

        teacher = self.post_json(
            "/api/teachers/",
            {"first_name": "Mary", "last_name": "Anning", "email": "mary@greenwood.test"},
        )
        self.assertEqual(teacher.status_code, 201)

        audit = self.client.get("/api/audit-events/")
        self.assertEqual(audit.status_code, 200)
        self.assertIn("events", audit.json())

    def test_role_groups_exist_and_map_to_business_roles(self):
        principal_group = Group.objects.get(name="Principal")
        clerk_group = Group.objects.get(name="Clerk")
        principal = User.objects.get(username="principal")
        clerk = User.objects.get(username="clerk")
        self.assertTrue(principal.groups.filter(pk=principal_group.pk).exists())
        self.assertTrue(clerk.groups.filter(pk=clerk_group.pk).exists())
        self.assertTrue(authentication.is_principal(principal))
        self.assertFalse(authentication.is_principal(clerk))
