import json
from pathlib import Path

from django.conf import settings
from django.contrib.auth.decorators import login_required
from django.db.models import Count
from django.http import JsonResponse
from django.shortcuts import render
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_http_methods

from . import administration, authentication, registration, transfer
from .models import Class, Grade, GradeCapacity, Student, Teacher, TeacherClass, YearPlan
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


def _principal_only_action(request):
    """Block non-Principal users from School administration write actions."""
    if authentication.is_principal(request.user):
        return None
    authentication.record_audit(
        request,
        authentication.AUDIT_ACCESS_DENIED,
        success=False,
        scope="administration",
        detail=f"Denied {request.method} {request.path} (Principal role required).",
    )
    return JsonResponse(
        {"error": "Only the Principal can make school administration changes.", "errors": {}},
        status=403,
    )


@login_required(login_url="/accounts/login/")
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


@authentication.require_authentication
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


@authentication.require_authentication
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


@authentication.require_authentication
@require_http_methods(["GET", "PUT", "PATCH", "DELETE"])
def student_detail_view(request, pk):
    if request.method not in ('GET',):
        denied = _principal_only_action(request)
        if denied is not None:
            return denied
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


@authentication.require_principal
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


@authentication.require_principal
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


@authentication.require_authentication
@require_http_methods(["GET", "POST"])
def grades_view(request):
    if request.method not in ('GET',):
        denied = _principal_only_action(request)
        if denied is not None:
            return denied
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


@authentication.require_authentication
@require_http_methods(["GET", "PUT", "PATCH", "DELETE"])
def grade_detail_view(request, pk):
    if request.method not in ('GET',):
        denied = _principal_only_action(request)
        if denied is not None:
            return denied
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


@authentication.require_authentication
@require_http_methods(["GET", "POST"])
def classes_view(request):
    if request.method not in ('GET',):
        denied = _principal_only_action(request)
        if denied is not None:
            return denied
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


@authentication.require_authentication
@require_http_methods(["GET", "PUT", "PATCH", "DELETE"])
def class_detail_view(request, pk):
    if request.method not in ('GET',):
        denied = _principal_only_action(request)
        if denied is not None:
            return denied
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


@authentication.require_principal
@require_http_methods(["GET", "POST"])
def year_plans_view(request):
    if request.method == "GET":
        return JsonResponse(
            {
                "year_plans": [
                    administration.serialize_year_plan(plan)
                    for plan in administration.list_year_plans()
                ]
            }
        )
    try:
        plan = administration.create_year_plan(_json_body(request))
    except RegistrationError as exc:
        return _error_response(exc)
    plan = administration.list_year_plans().get(pk=plan.pk)
    return JsonResponse(
        {"year_plan": administration.serialize_year_plan(plan)}, status=201
    )


@authentication.require_principal
@require_http_methods(["GET", "PUT", "PATCH", "DELETE"])
def year_plan_detail_view(request, pk):
    try:
        plan = administration.list_year_plans().get(pk=pk)
    except YearPlan.DoesNotExist:
        return _not_found("Year plan")
    if request.method == "GET":
        return JsonResponse({"year_plan": administration.serialize_year_plan(plan)})
    if request.method == "DELETE":
        plan.delete()
        return JsonResponse({"message": "Year plan removed."})
    try:
        plan = administration.update_year_plan(plan, _json_body(request))
    except RegistrationError as exc:
        return _error_response(exc)
    plan = administration.list_year_plans().get(pk=plan.pk)
    return JsonResponse({"year_plan": administration.serialize_year_plan(plan)})


@authentication.require_principal
@require_http_methods(["GET", "POST"])
def year_plan_teacher_classes_view(request, pk):
    try:
        plan = YearPlan.objects.get(pk=pk)
    except YearPlan.DoesNotExist:
        return _not_found("Year plan")
    if request.method == "GET":
        return JsonResponse(
            {
                "teacher_classes": [
                    administration.serialize_teacher_class(item)
                    for item in administration.list_teacher_classes(plan)
                ]
            }
        )
    try:
        item = administration.create_teacher_class(_json_body(request), plan)
    except RegistrationError as exc:
        return _error_response(exc)
    item = administration.list_teacher_classes().get(pk=item.pk)
    return JsonResponse(
        {"teacher_class": administration.serialize_teacher_class(item)}, status=201
    )


@authentication.require_principal
@require_http_methods(["GET", "POST"])
def teacher_classes_view(request):
    if request.method == "GET":
        plan_id = request.GET.get("year_plan_id")
        plan = None
        if plan_id not in (None, ""):
            try:
                plan = YearPlan.objects.get(pk=int(plan_id))
            except (YearPlan.DoesNotExist, TypeError, ValueError):
                return _not_found("Year plan")
        return JsonResponse(
            {
                "teacher_classes": [
                    administration.serialize_teacher_class(item)
                    for item in administration.list_teacher_classes(plan)
                ]
            }
        )
    try:
        item = administration.create_teacher_class(_json_body(request))
    except RegistrationError as exc:
        return _error_response(exc)
    item = administration.list_teacher_classes().get(pk=item.pk)
    return JsonResponse(
        {"teacher_class": administration.serialize_teacher_class(item)}, status=201
    )


@authentication.require_principal
@require_http_methods(["GET", "PUT", "PATCH", "DELETE"])
def teacher_class_detail_view(request, pk):
    try:
        item = administration.list_teacher_classes().get(pk=pk)
    except TeacherClass.DoesNotExist:
        return _not_found("Teacher class")
    if request.method == "GET":
        return JsonResponse(
            {"teacher_class": administration.serialize_teacher_class(item)}
        )
    if request.method == "DELETE":
        item.delete()
        return JsonResponse({"message": "Teacher class assignment removed."})
    try:
        item = administration.update_teacher_class(item, _json_body(request))
    except RegistrationError as exc:
        return _error_response(exc)
    item = administration.list_teacher_classes().get(pk=item.pk)
    return JsonResponse(
        {"teacher_class": administration.serialize_teacher_class(item)}
    )


@authentication.require_principal
@require_http_methods(["GET", "POST"])
def year_plan_grade_capacities_view(request, pk):
    try:
        plan = YearPlan.objects.get(pk=pk)
    except YearPlan.DoesNotExist:
        return _not_found("Year plan")
    if request.method == "GET":
        return JsonResponse(
            {
                "grade_capacities": [
                    administration.serialize_grade_capacity(item)
                    for item in administration.list_grade_capacities(plan)
                ]
            }
        )
    try:
        item = administration.create_grade_capacity(_json_body(request), plan)
    except RegistrationError as exc:
        return _error_response(exc)
    item = administration.list_grade_capacities().get(pk=item.pk)
    return JsonResponse(
        {"grade_capacity": administration.serialize_grade_capacity(item)}, status=201
    )


@authentication.require_principal
@require_http_methods(["GET", "POST"])
def grade_capacities_view(request):
    if request.method == "GET":
        plan_id = request.GET.get("year_plan_id")
        plan = None
        if plan_id not in (None, ""):
            try:
                plan = YearPlan.objects.get(pk=int(plan_id))
            except (YearPlan.DoesNotExist, TypeError, ValueError):
                return _not_found("Year plan")
        return JsonResponse(
            {
                "grade_capacities": [
                    administration.serialize_grade_capacity(item)
                    for item in administration.list_grade_capacities(plan)
                ]
            }
        )
    try:
        item = administration.create_grade_capacity(_json_body(request))
    except RegistrationError as exc:
        return _error_response(exc)
    item = administration.list_grade_capacities().get(pk=item.pk)
    return JsonResponse(
        {"grade_capacity": administration.serialize_grade_capacity(item)}, status=201
    )


@authentication.require_principal
@require_http_methods(["GET", "PUT", "PATCH", "DELETE"])
def grade_capacity_detail_view(request, pk):
    try:
        item = administration.list_grade_capacities().get(pk=pk)
    except GradeCapacity.DoesNotExist:
        return _not_found("Grade capacity")
    if request.method == "GET":
        return JsonResponse(
            {"grade_capacity": administration.serialize_grade_capacity(item)}
        )
    if request.method == "DELETE":
        item.delete()
        return JsonResponse({"message": "Grade capacity removed."})
    try:
        item = administration.update_grade_capacity(item, _json_body(request))
    except RegistrationError as exc:
        return _error_response(exc)
    item = administration.list_grade_capacities().get(pk=item.pk)
    return JsonResponse(
        {"grade_capacity": administration.serialize_grade_capacity(item)}
    )


# Transfer (Transfer promoted, Transfer leaving)

def _serialize_students(students):
    return [administration.serialize_student(student) for student in students]


@authentication.require_authentication
@require_http_methods(["GET"])
def transfer_overview_view(request):
    return JsonResponse({"grades": transfer.grade_progression()})


@authentication.require_authentication
@require_http_methods(["POST"])
def transfer_promoted_view(request):
    try:
        result = transfer.transfer_promoted(_json_body(request))
    except RegistrationError as exc:
        return _error_response(exc)
    promoted = result["promoted"]
    graduated = result["graduated"]
    parts = []
    if promoted:
        parts.append(f"{len(promoted)} promoted to next grade")
    if graduated:
        parts.append(f"{len(graduated)} graduated (class assignment removed)")
    message = ", ".join(parts).capitalize() + "." if parts else "No students transferred."
    return JsonResponse(
        {
            "message": message,
            "promoted": _serialize_students(promoted),
            "graduated": _serialize_students(graduated),
            "promoted_count": len(promoted),
            "graduated_count": len(graduated),
        }
    )


@authentication.require_authentication
@require_http_methods(["POST"])
def transfer_leaving_view(request):
    try:
        leaving = transfer.transfer_leaving(_json_body(request))
    except RegistrationError as exc:
        return _error_response(exc)
    count = len(leaving)
    return JsonResponse(
        {
            "message": f"{count} leaving student{'s' if count != 1 else ''} unassigned from class.",
            "students": _serialize_students(leaving),
            "leaving": _serialize_students(leaving),
            "count": count,
        }
    )
