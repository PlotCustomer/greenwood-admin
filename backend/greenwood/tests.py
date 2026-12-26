import json
from datetime import date

from django.middleware.csrf import _get_new_csrf_string, _mask_cipher_secret
from django.test import TestCase
from django.urls import reverse

from .models import Class, Grade, Student, Teacher


class GreenwoodAdminAPITests(TestCase):
    def setUp(self):
        self.grade = Grade.objects.create(name="Grade 1", max_capacity=2)
        self.teacher = Teacher.objects.create(
            first_name="Ada",
            last_name="Lovelace",
            email="ada@example.com",
            phone="555-0101",
        )
        self.school_class = Class.objects.create(
            name="Room 1A",
            room="101",
            grade=self.grade,
            teacher=self.teacher,
        )

    def post_json(self, path, data):
        return self.client.post(
            path,
            data=json.dumps(data),
            content_type="application/json",
        )

    def put_json(self, path, data):
        return self.client.put(
            path,
            data=json.dumps(data),
            content_type="application/json",
        )

    def student_payload(self, **overrides):
        payload = {
            "first_name": "Maya",
            "last_name": "Thompson",
            "date_of_birth": "2018-04-12",
            "guardian_name": "Jordan Thompson",
            "guardian_email": "jordan@example.com",
            "guardian_phone": "555-0102",
            "address": "1 School Lane",
            "class_assigned_id": self.school_class.pk,
        }
        payload.update(overrides)
        return payload

    def test_health_and_index(self):
        health = self.client.get("/api/health/")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json()["application"], "Greenwood Admin")

        home = self.client.get("/")
        self.assertEqual(home.status_code, 200)
        self.assertContains(home, "Greenwood Admin")

    def test_registration_validates_then_assigns_student_to_class(self):
        response = self.post_json("/api/registration/", self.student_payload())
        self.assertEqual(response.status_code, 201)
        body = response.json()
        self.assertEqual(body["student"]["full_name"], "Maya Thompson")
        self.assertEqual(body["student"]["class_assigned_id"], self.school_class.pk)
        self.assertEqual(body["student"]["grade_name"], "Grade 1")
        self.assertEqual(Student.objects.count(), 1)

    def test_registration_rejects_missing_fields(self):
        response = self.post_json(
            "/api/registration/",
            self.student_payload(first_name="", guardian_email="not-an-email"),
        )
        self.assertEqual(response.status_code, 400)
        errors = response.json()["errors"]
        self.assertIn("first_name", errors)
        self.assertIn("guardian_email", errors)
        self.assertEqual(Student.objects.count(), 0)

    def test_registration_rejects_invalid_future_date(self):
        future = date.today().replace(year=date.today().year + 1).isoformat()
        response = self.post_json(
            "/api/registration/",
            self.student_payload(date_of_birth=future),
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("date_of_birth", response.json()["errors"])

    def test_registration_enforces_grade_max_capacity(self):
        self.assertEqual(
            self.post_json(
                "/api/registration/",
                self.student_payload(first_name="First"),
            ).status_code,
            201,
        )
        self.assertEqual(
            self.post_json(
                "/api/registration/",
                self.student_payload(first_name="Second"),
            ).status_code,
            201,
        )
        response = self.post_json(
            "/api/registration/",
            self.student_payload(first_name="Third"),
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("class_assigned_id", response.json()["errors"])
        self.assertEqual(Student.objects.count(), 2)

    def test_manage_students_crud(self):
        created = self.post_json("/api/students/", self.student_payload())
        self.assertEqual(created.status_code, 201)
        student_id = created.json()["student"]["id"]

        listing = self.client.get("/api/students/")
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(len(listing.json()["students"]), 1)

        updated = self.put_json(
            f"/api/students/{student_id}/",
            self.student_payload(first_name="Maya Rose"),
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.json()["student"]["first_name"], "Maya Rose")

        deleted = self.client.delete(f"/api/students/{student_id}/")
        self.assertEqual(deleted.status_code, 200)
        self.assertEqual(Student.objects.count(), 0)

    def test_manage_teachers_crud(self):
        created = self.post_json(
            "/api/teachers/",
            {
                "first_name": "Grace",
                "last_name": "Hopper",
                "email": "grace@example.com",
                "phone": "555-0199",
            },
        )
        self.assertEqual(created.status_code, 201)
        teacher_id = created.json()["teacher"]["id"]

        updated = self.put_json(
            f"/api/teachers/{teacher_id}/",
            {
                "first_name": "Grace",
                "last_name": "Hopper",
                "email": "grace.hopper@example.com",
                "phone": "555-0198",
            },
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.json()["teacher"]["email"], "grace.hopper@example.com")

        deleted = self.client.delete(f"/api/teachers/{teacher_id}/")
        self.assertEqual(deleted.status_code, 200)
        self.assertFalse(Teacher.objects.filter(pk=teacher_id).exists())

    def test_manage_grades_and_classes(self):
        grade_response = self.post_json(
            "/api/grades/",
            {"name": "Grade 2", "max_capacity": 24},
        )
        self.assertEqual(grade_response.status_code, 201)
        grade_id = grade_response.json()["grade"]["id"]

        class_response = self.post_json(
            "/api/classes/",
            {
                "name": "Room 2B",
                "room": "202",
                "grade_id": grade_id,
                "teacher_id": self.teacher.pk,
            },
        )
        self.assertEqual(class_response.status_code, 201)
        class_id = class_response.json()["class"]["id"]
        self.assertEqual(class_response.json()["class"]["teacher_id"], self.teacher.pk)

        classes = self.client.get("/api/classes/")
        self.assertEqual(classes.status_code, 200)
        self.assertGreaterEqual(len(classes.json()["classes"]), 2)

        updated = self.put_json(
            f"/api/classes/{class_id}/",
            {
                "name": "Room 2B Advanced",
                "room": "203",
                "grade_id": grade_id,
                "teacher_id": None,
            },
        )
        self.assertEqual(updated.status_code, 200)
        self.assertIsNone(updated.json()["class"]["teacher_id"])

        self.assertEqual(
            self.client.delete(f"/api/classes/{class_id}/").status_code, 200
        )
        self.assertEqual(
            self.client.delete(f"/api/grades/{grade_id}/").status_code, 200
        )

    def test_csrf_post_succeeds_behind_https_proxy(self):
        client = self.client_class(enforce_csrf_checks=True)
        token = _mask_cipher_secret(_get_new_csrf_string())
        client.cookies["csrftoken"] = token

        response = client.post(
            "/api/grades/",
            data=json.dumps({"name": "Grade 3", "max_capacity": 20}),
            content_type="application/json",
            HTTP_HOST="staging.example.test",
            HTTP_ORIGIN="https://staging.example.test",
            HTTP_REFERER="https://staging.example.test/",
            HTTP_X_FORWARDED_PROTO="https",
            HTTP_X_CSRFTOKEN=token,
        )

        self.assertEqual(response.status_code, 201)
