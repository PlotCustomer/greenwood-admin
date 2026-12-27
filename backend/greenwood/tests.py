import json
from datetime import date

from django.contrib.auth.models import User
from django.middleware.csrf import _get_new_csrf_string, _mask_cipher_secret
from django.test import TestCase
from django.urls import reverse

from .models import Class, Grade, GradeCapacity, Student, Teacher, TeacherClass, YearPlan


class GreenwoodAdminAPITests(TestCase):
    def setUp(self):
        self.client.force_login(User.objects.get(username="principal"))
        self.grade = Grade.objects.create(name="Grade 1", max_capacity=2)
        self.school_class = Class.objects.create(
            name="Room 1A",
            room="101",
            grade=self.grade,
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
            },
        )
        self.assertEqual(class_response.status_code, 201)
        class_id = class_response.json()["class"]["id"]
        self.assertNotIn("teacher_id", class_response.json()["class"])
        self.assertNotIn("teacher_name", class_response.json()["class"])

        classes = self.client.get("/api/classes/")
        self.assertEqual(classes.status_code, 200)
        self.assertGreaterEqual(len(classes.json()["classes"]), 2)

        updated = self.put_json(
            f"/api/classes/{class_id}/",
            {
                "name": "Room 2B Advanced",
                "room": "203",
                "grade_id": grade_id,
            },
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.json()["class"]["name"], "Room 2B Advanced")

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
        client.force_login(User.objects.get(username="principal"))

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


class YearPlansAPITests(TestCase):
    def setUp(self):
        self.client.force_login(User.objects.get(username="principal"))
        self.grade = Grade.objects.create(name="Grade 4", max_capacity=30)
        self.other_grade = Grade.objects.create(name="Grade 5", max_capacity=28)
        self.teacher = Teacher.objects.create(
            first_name="Katherine",
            last_name="Johnson",
            email="katherine@example.com",
            phone="555-0120",
        )
        self.other_teacher = Teacher.objects.create(
            first_name="Dorothy",
            last_name="Vaughan",
            email="dorothy@example.com",
            phone="555-0121",
        )
        self.school_class = Class.objects.create(
            name="Room 4A",
            room="401",
            grade=self.grade,
        )
        self.other_class = Class.objects.create(
            name="Room 5B",
            room="502",
            grade=self.other_grade,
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

    def test_manage_year_plans_crud(self):
        created = self.post_json("/api/year-plans/", {"name": "2026-2027"})
        self.assertEqual(created.status_code, 201)
        plan_id = created.json()["year_plan"]["id"]

        listing = self.client.get("/api/year-plans/")
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(len(listing.json()["year_plans"]), 1)

        updated = self.put_json(
            f"/api/year-plans/{plan_id}/", {"name": "2026-2027 School Year"}
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(
            updated.json()["year_plan"]["name"], "2026-2027 School Year"
        )

        duplicate = self.post_json("/api/year-plans/", {"name": "2026-2027"})
        self.assertEqual(duplicate.status_code, 201)
        conflict = self.put_json(
            f"/api/year-plans/{duplicate.json()['year_plan']['id']}/",
            {"name": "2026-2027 School Year"},
        )
        self.assertEqual(conflict.status_code, 400)

        deleted = self.client.delete(f"/api/year-plans/{plan_id}/")
        self.assertEqual(deleted.status_code, 200)
        self.assertEqual(YearPlan.objects.count(), 1)

    def test_year_plan_aggregates_teacher_classes_and_grade_capacities(self):
        plan = self.post_json("/api/year-plans/", {"name": "2027-2028"}).json()[
            "year_plan"
        ]

        teacher_class = self.post_json(
            f"/api/year-plans/{plan['id']}/teacher-classes/",
            {"class_id": self.school_class.pk, "teacher_id": self.teacher.pk},
        )
        self.assertEqual(teacher_class.status_code, 201)
        body = teacher_class.json()["teacher_class"]
        self.assertEqual(body["year_plan_id"], plan["id"])
        self.assertEqual(body["class_id"], self.school_class.pk)
        self.assertEqual(body["class_name"], "Room 4A")
        self.assertEqual(body["grade_name"], "Grade 4")
        self.assertEqual(body["teacher_id"], self.teacher.pk)
        self.assertEqual(body["teacher_name"], "Katherine Johnson")

        capacity = self.post_json(
            f"/api/year-plans/{plan['id']}/grade-capacities/",
            {"grade_id": self.grade.pk, "capacity": 32},
        )
        self.assertEqual(capacity.status_code, 201)
        capacity_body = capacity.json()["grade_capacity"]
        self.assertEqual(capacity_body["year_plan_id"], plan["id"])
        self.assertEqual(capacity_body["grade_id"], self.grade.pk)
        self.assertEqual(capacity_body["grade_name"], "Grade 4")
        self.assertEqual(capacity_body["capacity"], 32)

        detail = self.client.get(f"/api/year-plans/{plan['id']}/").json()["year_plan"]
        self.assertEqual(detail["teacher_class_count"], 1)
        self.assertEqual(detail["grade_capacity_count"], 1)
        self.assertEqual(len(detail["teacher_classes"]), 1)
        self.assertEqual(len(detail["grade_capacities"]), 1)

        self.assertEqual(TeacherClass.objects.count(), 1)
        self.assertEqual(GradeCapacity.objects.count(), 1)
        self.assertEqual(YearPlan.objects.get(pk=plan["id"]).name, "2027-2028")

    def test_teacher_class_and_grade_capacity_validation_and_updates(self):
        plan = self.post_json("/api/year-plans/", {"name": "2028-2029"}).json()[
            "year_plan"
        ]
        payload = {"class_id": self.school_class.pk, "teacher_id": self.teacher.pk}
        created = self.post_json(
            f"/api/year-plans/{plan['id']}/teacher-classes/", payload
        )
        self.assertEqual(created.status_code, 201)
        item_id = created.json()["teacher_class"]["id"]

        duplicate = self.post_json(
            f"/api/year-plans/{plan['id']}/teacher-classes/", payload
        )
        self.assertEqual(duplicate.status_code, 400)

        updated = self.put_json(
            f"/api/teacher-classes/{item_id}/",
            {"class_id": self.other_class.pk, "teacher_id": self.other_teacher.pk},
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(
            updated.json()["teacher_class"]["class_name"], "Room 5B"
        )
        self.assertEqual(
            updated.json()["teacher_class"]["teacher_name"], "Dorothy Vaughan"
        )

        grade_capacity = self.post_json(
            f"/api/year-plans/{plan['id']}/grade-capacities/",
            {"grade_id": self.grade.pk, "capacity": 25},
        )
        self.assertEqual(grade_capacity.status_code, 201)
        capacity_id = grade_capacity.json()["grade_capacity"]["id"]

        duplicate_capacity = self.post_json(
            f"/api/year-plans/{plan['id']}/grade-capacities/",
            {"grade_id": self.grade.pk, "capacity": 22},
        )
        self.assertEqual(duplicate_capacity.status_code, 400)

        invalid_capacity = self.put_json(
            f"/api/grade-capacities/{capacity_id}/",
            {"grade_id": self.grade.pk, "capacity": 0},
        )
        self.assertEqual(invalid_capacity.status_code, 400)

        updated_capacity = self.put_json(
            f"/api/grade-capacities/{capacity_id}/",
            {"grade_id": self.grade.pk, "capacity": 27},
        )
        self.assertEqual(updated_capacity.status_code, 200)
        self.assertEqual(updated_capacity.json()["grade_capacity"]["capacity"], 27)

        self.assertEqual(
            self.client.delete(f"/api/teacher-classes/{item_id}/").status_code, 200
        )
        self.assertEqual(
            self.client.delete(f"/api/grade-capacities/{capacity_id}/").status_code,
            200,
        )
        self.assertEqual(TeacherClass.objects.count(), 0)
        self.assertEqual(GradeCapacity.objects.count(), 0)

    def test_deleting_year_plan_cascades_to_aggregated_parts(self):
        plan = self.post_json("/api/year-plans/", {"name": "2029-2030"}).json()[
            "year_plan"
        ]
        self.post_json(
            f"/api/year-plans/{plan['id']}/teacher-classes/",
            {"class_id": self.school_class.pk, "teacher_id": self.teacher.pk},
        )
        self.post_json(
            f"/api/year-plans/{plan['id']}/grade-capacities/",
            {"grade_id": self.grade.pk},
        )
        self.assertEqual(
            self.client.delete(f"/api/year-plans/{plan['id']}/").status_code, 200
        )
        self.assertEqual(TeacherClass.objects.count(), 0)
        self.assertEqual(GradeCapacity.objects.count(), 0)


class TransferAPITests(TestCase):
    def setUp(self):
        self.client.force_login(User.objects.get(username="principal"))
        self.grade1 = Grade.objects.create(name="Grade 1", max_capacity=30)
        self.grade2 = Grade.objects.create(name="Grade 2", max_capacity=30)
        self.grade3 = Grade.objects.create(name="Grade 3", max_capacity=30)
        self.class1a = Class.objects.create(
            name="1A", room="101", grade=self.grade1
        )
        self.class1b = Class.objects.create(
            name="1B", room="102", grade=self.grade1
        )
        self.class2a = Class.objects.create(
            name="2A", room="201", grade=self.grade2
        )
        self.class2b = Class.objects.create(
            name="2B", room="202", grade=self.grade2
        )
        self.class3a = Class.objects.create(
            name="3A", room="301", grade=self.grade3
        )

    def post_json(self, path, data):
        return self.client.post(
            path,
            data=json.dumps(data),
            content_type="application/json",
        )

    def make_student(self, first_name, class_obj, **overrides):
        data = {
            "first_name": first_name,
            "last_name": "Student",
            "date_of_birth": "2016-05-10",
            "guardian_name": f"{first_name} Parent",
            "guardian_email": f"{first_name.lower()}@example.com",
            "guardian_phone": "555-0100",
            "address": "2 School Lane",
            "class_assigned_id": class_obj.pk if class_obj else "",
        }
        data.update(overrides)
        return self.post_json("/api/registration/", data).json()["student"]

    def test_overview_orders_grades_naturally_and_flags_final_year(self):
        Grade.objects.create(name="Grade 10", max_capacity=30)
        Grade.objects.create(name="Grade 4", max_capacity=30)
        response = self.client.get("/api/transfer/")
        self.assertEqual(response.status_code, 200)
        grades = response.json()["grades"]
        self.assertEqual(
            [item["name"] for item in grades],
            ["Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 10"],
        )
        self.assertFalse(grades[0]["is_final_year"])
        self.assertEqual(grades[0]["next_grade_name"], "Grade 2")
        self.assertTrue(grades[-1]["is_final_year"])
        self.assertIsNone(grades[-1]["next_grade_id"])

    def test_transfer_promoted_assigns_next_grade_class(self):
        s1 = self.make_student("Ada", self.class1a)
        s2 = self.make_student("Ben", self.class1b)
        s3 = self.make_student("Cara", self.class1a)

        response = self.post_json(
            "/api/transfer/promoted/",
            {"student_ids": [s1["id"], s2["id"]]},
        )
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["promoted_count"], 2)
        self.assertEqual(body["graduated_count"], 0)
        for item in body["promoted"]:
            self.assertEqual(item["grade_name"], "Grade 2")
        assigned_ids = {item["class_assigned_id"] for item in body["promoted"]}
        self.assertEqual(assigned_ids, {self.class2a.pk, self.class2b.pk})

        # Unselected student stays in Grade 1.
        s3_after = Student.objects.get(pk=s3["id"])
        self.assertEqual(s3_after.class_assigned_id, self.class1a.pk)

    def test_transfer_promoted_respects_explicit_target_class(self):
        s1 = self.make_student("Ada", self.class1a)
        s2 = self.make_student("Ben", self.class1b)
        response = self.post_json(
            "/api/transfer/promoted/",
            {"student_ids": [s1["id"], s2["id"]], "target_class_id": self.class2b.pk},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            {s["class_assigned_id"] for s in response.json()["promoted"]},
            {self.class2b.pk},
        )

    def test_transfer_promoted_final_year_removes_assignment_not_student(self):
        senior = self.make_student("Sam", self.class3a)
        response = self.post_json(
            "/api/transfer/promoted/",
            {"student_ids": [senior["id"]]},
        )
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["graduated_count"], 1)
        self.assertEqual(body["promoted_count"], 0)
        self.assertIsNone(body["graduated"][0]["class_assigned_id"])
        self.assertIsNone(body["graduated"][0]["grade_name"])

        # Student record is kept (not deleted), with class unassigned.
        senior_after = Student.objects.get(pk=senior["id"])
        self.assertIsNone(senior_after.class_assigned_id)

    def test_transfer_promoted_mixed_final_and_non_final(self):
        junior = self.make_student("Jo", self.class1a)
        senior = self.make_student("Lee", self.class3a)
        response = self.post_json(
            "/api/transfer/promoted/",
            {"student_ids": [junior["id"], senior["id"]]},
        )
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["promoted_count"], 1)
        self.assertEqual(body["graduated_count"], 1)
        self.assertEqual(body["promoted"][0]["id"], junior["id"])
        self.assertEqual(body["promoted"][0]["grade_name"], "Grade 2")
        self.assertEqual(body["graduated"][0]["id"], senior["id"])
        self.assertIsNone(body["graduated"][0]["class_assigned_id"])

    def test_transfer_promoted_by_class_and_grade_selection(self):
        s1 = self.make_student("Ada", self.class1a)
        s2 = self.make_student("Ben", self.class1b)
        response = self.post_json(
            "/api/transfer/promoted/", {"class_id": self.class1a.pk}
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["promoted"][0]["id"], s1["id"])

        response = self.post_json(
            "/api/transfer/promoted/", {"grade_id": self.grade1.pk}
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["promoted"][0]["id"], s2["id"])

    def test_transfer_promoted_enforces_target_grade_capacity_atomically(self):
        self.grade2.max_capacity = 1
        self.grade2.save(update_fields=["max_capacity"])
        self.make_student("Existing", self.class2a)
        a = self.make_student("Ada", self.class1a)
        b = self.make_student("Ben", self.class1b)

        response = self.post_json(
            "/api/transfer/promoted/",
            {"student_ids": [a["id"], b["id"]]},
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("class_assigned_id", response.json()["errors"])

        # Nothing changed when capacity check fails.
        self.assertEqual(
            Student.objects.get(pk=a["id"]).class_assigned_id, self.class1a.pk
        )
        self.assertEqual(
            Student.objects.get(pk=b["id"]).class_assigned_id, self.class1b.pk
        )

    def test_transfer_promoted_rejects_unassigned_student_without_partial_changes(self):
        a = self.make_student("Ada", self.class1a)
        orphan = Student.objects.create(
            first_name="No",
            last_name="Class",
            date_of_birth="2016-01-01",
            guardian_name="Parent",
            guardian_email="p@example.com",
            guardian_phone="555",
        )
        response = self.post_json(
            "/api/transfer/promoted/",
            {"student_ids": [a["id"], orphan.pk]},
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("student_ids", response.json()["errors"])
        self.assertEqual(
            Student.objects.get(pk=a["id"]).class_assigned_id, self.class1a.pk
        )

    def test_transfer_promoted_validation_errors(self):
        response = self.post_json("/api/transfer/promoted/", {"student_ids": []})
        self.assertEqual(response.status_code, 400)
        self.assertIn("student_ids", response.json()["errors"])

        response = self.post_json(
            "/api/transfer/promoted/", {"student_ids": [999999]}
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("student_ids", response.json()["errors"])

        s1 = self.make_student("Ada", self.class1a)
        response = self.post_json(
            "/api/transfer/promoted/",
            {"student_ids": [s1["id"]], "target_class_id": self.class3a.pk},
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("target_class_id", response.json()["errors"])

    def test_transfer_leaving_removes_class_assignment(self):
        s1 = self.make_student("Ada", self.class1a)
        s2 = self.make_student("Ben", self.class1b)
        response = self.post_json(
            "/api/transfer/leaving/",
            {"student_ids": [s1["id"], s2["id"]]},
        )
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["count"], 2)
        for item in body["students"]:
            self.assertIsNone(item["class_assigned_id"])
            self.assertIsNone(item["grade_name"])

        self.assertEqual(Student.objects.count(), 2)
        self.assertIsNone(Student.objects.get(pk=s1["id"]).class_assigned_id)
        self.assertIsNone(Student.objects.get(pk=s2["id"]).class_assigned_id)

    def test_transfer_leaving_single_student_and_missing_validation(self):
        s1 = self.make_student("Ada", self.class1a)
        response = self.post_json(
            "/api/transfer/leaving/", {"student_id": s1["id"]}
        )
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(Student.objects.get(pk=s1["id"]).class_assigned_id)

        response = self.post_json("/api/transfer/leaving/", {})
        self.assertEqual(response.status_code, 400)
        self.assertIn("student_ids", response.json()["errors"])
