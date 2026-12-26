import json
from pathlib import Path

from django.conf import settings
from django.db.models import Count
from django.http import JsonResponse
from django.shortcuts import render
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_http_methods

from . import administration, registration
from .models import Class, Grade, Student, Teacher
from .registration import RegistrationError


def _json_body(request):
    if not request.body:
        return {}
    try:
        payload = json.loads(request.body.decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        raise RegistrationError("Invalid JSON request body.")
    if not isinstance(payload, dict):
        raise RegistrationError("Invalid JSON request body.")
    return payload


def _error_response(exc, status=400):
    return JsonResponse(
        {"error": exc.message, "errors": exc.errors},
        status=status,
    )


def _not_found(label="Record"):
    return JsonResponse(
        {"error": f"{label} not found.", "errors": {}},
        status=404,
    )


@ensure_csrf_cookie
def index(request):
    manifest_paths = [
        settings.BASE_DIR / "greenwood" / "static" / "webui" / ".vite" / "manifest.json",
        settings.STATIC_ROOT / "webui" / ".vite" / "manifest.json",
    ]
    script = None
    styles = []
    for path in manifest_paths:
        if path.exists():
            manifest = json.loads(path.read_text(encoding="utf-8"))
            entry = manifest.get("src/main.tsx") or next(iter(manifest.values()), None)
            if entry:
                script = "webui/" + entry["file"]
                styles = ["webui/" + css for css in entry.get("css", [])]
            break
    return render(request, "index.html", {"script": script, "styles": styles})


@require_http_methods(["GET"])
def health(request):
    return JsonResponse({"status": "ok", "application": "Greenwood Admin"})


@require_http_methods(["POST"])
def registration_view(request):
    try:
        student = registration.register_student(_json_body(request))
    except RegistrationError as exc:
        return _error_response(exc)
    return JsonResponse(
        {
            "message": "New student registered and assigned to class.",
            "student": administration.serialize_student(
                Student.objects.select_related(
                    "class_assigned", "class_assigned__grade"
                ).get(pk=student.pk)
            ),
        },
        status=201,
    )


@require_http_methods(["GET", "POST"])
def students_view(request):
    if request.method == "GET":
        return JsonResponse(
            {"students": [administration.serialize_student(s) for s in administration.list_students()]}
        )
    try:
        student = registration.register_student(_json_body(request))
    except RegistrationError as exc:
        return _error_response(exc)
    return JsonResponse(
        {"student": administration.serialize_student(student)}, status=201
    )


@require_http_methods(["GET", "PUT", "PATCH", "DELETE"])
def student_detail_view(request, pk):
    try:
        student = administration.list_students().get(pk=pk)
    except Student.DoesNotExist:
        return _not_found("Student")

    if request.method == "GET":
        return JsonResponse({"student": administration.serialize_student(student)})
    if request.method == "DELETE":
        student.delete()
        return JsonResponse({"message": "Student removed."})
    try:
        student = registration.update_student(student, _json_body(request))
    except RegistrationError as exc:
        return _error_response(exc)
    student = administration.list_students().get(pk=student.pk)
    return JsonResponse({"student": administration.serialize_student(student)})


@require_http_methods(["GET", "POST"])
def teachers_view(request):
    if request.method == "GET":
        return JsonResponse(
            {"teachers": [administration.serialize_teacher(t) for t in administration.list_teachers()]}
        )
    try:
        teacher = administration.create_teacher(_json_body(request))
    except RegistrationError as exc:
        return _error_response(exc)
    return JsonResponse(
        {"teacher": administration.serialize_teacher(teacher)}, status=201
    )


@require_http_methods(["GET", "PUT", "PATCH", "DELETE"])
def teacher_detail_view(request, pk):
    try:
        teacher = Teacher.objects.get(pk=pk)
    except Teacher.DoesNotExist:
        return _not_found("Teacher")
    if request.method == "GET":
        return JsonResponse({"teacher": administration.serialize_teacher(teacher)})
    if request.method == "DELETE":
        teacher.delete()
        return JsonResponse({"message": "Teacher removed."})
    try:
        teacher = administration.update_teacher(teacher, _json_body(request))
    except RegistrationError as exc:
        return _error_response(exc)
    return JsonResponse({"teacher": administration.serialize_teacher(teacher)})


@require_http_methods(["GET", "POST"])
def grades_view(request):
    if request.method == "GET":
        grades = Grade.objects.annotate(
            class_count=Count("classes", distinct=True)
        ).order_by("name")
        student_counts = {
            row["class_assigned__grade_id"]: row["total"]
            for row in Student.objects.filter(
                class_assigned__isnull=False
            )
            .values("class_assigned__grade_id")
            .annotate(total=Count("id"))
        }
        payload = []
        for grade in grades:
            item = administration.serialize_grade(grade)
            item["student_count"] = student_counts.get(grade.pk, 0)
            payload.append(item)
        return JsonResponse({"grades": payload})
    try:
        grade = administration.create_grade(_json_body(request))
    except RegistrationError as exc:
        return _error_response(exc)
    return JsonResponse(
        {"grade": administration.serialize_grade(grade)}, status=201
    )


@require_http_methods(["GET", "PUT", "PATCH", "DELETE"])
def grade_detail_view(request, pk):
    try:
        grade = Grade.objects.get(pk=pk)
    except Grade.DoesNotExist:
        return _not_found("Grade")
    if request.method == "GET":
        item = administration.serialize_grade(grade)
        item["student_count"] = Student.objects.filter(
            class_assigned__grade=grade
        ).count()
        return JsonResponse({"grade": item})
    if request.method == "DELETE":
        grade.delete()
        return JsonResponse({"message": "Grade removed."})
    try:
        grade = administration.update_grade(grade, _json_body(request))
    except RegistrationError as exc:
        return _error_response(exc)
    item = administration.serialize_grade(grade)
    item["student_count"] = Student.objects.filter(
        class_assigned__grade=grade
    ).count()
    return JsonResponse({"grade": item})


@require_http_methods(["GET", "POST"])
def classes_view(request):
    if request.method == "GET":
        return JsonResponse(
            {"classes": [administration.serialize_class(c) for c in administration.list_classes()]}
        )
    try:
        class_obj = administration.create_class(_json_body(request))
    except RegistrationError as exc:
        return _error_response(exc)
    class_obj = administration.list_classes().get(pk=class_obj.pk)
    return JsonResponse(
        {"class": administration.serialize_class(class_obj)}, status=201
    )


@require_http_methods(["GET", "PUT", "PATCH", "DELETE"])
def class_detail_view(request, pk):
    try:
        class_obj = administration.list_classes().get(pk=pk)
    except Class.DoesNotExist:
        return _not_found("Class")
    if request.method == "GET":
        return JsonResponse({"class": administration.serialize_class(class_obj)})
    if request.method == "DELETE":
        class_obj.delete()
        return JsonResponse({"message": "Class removed."})
    try:
        class_obj = administration.update_class(class_obj, _json_body(request))
    except RegistrationError as exc:
        return _error_response(exc)
    class_obj = administration.list_classes().get(pk=class_obj.pk)
    return JsonResponse({"class": administration.serialize_class(class_obj)})
