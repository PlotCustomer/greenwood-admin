"""The Administration application function.

Implements the Manage students, Manage classes, Manage teachers and Manage
grades application processes for the Greenwood Admin component.
"""
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.db.models import Count

from .models import Class, Grade, Student, Teacher
from .registration import RegistrationError


def _text(data, field, label, required=False):
    value = str(data.get(field, "") or "").strip()
    if required and not value:
        raise RegistrationError(
            "Please correct the highlighted fields.",
            {field: f"{label} is required."},
        )
    return value


def _email(data, field, label, required=True):
    value = _text(data, field, label, required=required)
    if value:
        try:
            validate_email(value)
        except DjangoValidationError as exc:
            raise RegistrationError(
                "Please correct the highlighted fields.",
                {field: f"Enter a valid email address for {label.lower()}."},
            ) from exc
        return value.lower()
    return ""


def _integer(data, field, label, minimum=None, required=True):
    raw = data.get(field)
    if raw in (None, ""):
        if required:
            raise RegistrationError(
                "Please correct the highlighted fields.",
                {field: f"{label} is required."},
            )
        return None
    try:
        value = int(raw)
    except (TypeError, ValueError) as exc:
        raise RegistrationError(
            "Please correct the highlighted fields.",
            {field: f"{label} must be a whole number."},
        ) from exc
    if minimum is not None and value < minimum:
        raise RegistrationError(
            "Please correct the highlighted fields.",
            {field: f"{label} must be at least {minimum}."},
        )
    return value


def serialize_student(student):
    return {
        "id": student.pk,
        "first_name": student.first_name,
        "last_name": student.last_name,
        "full_name": student.full_name,
        "date_of_birth": student.date_of_birth.isoformat(),
        "guardian_name": student.guardian_name,
        "guardian_email": student.guardian_email,
        "guardian_phone": student.guardian_phone,
        "address": student.address,
        "class_assigned_id": student.class_assigned_id,
        "class_assigned_name": student.class_assigned.name if student.class_assigned else None,
        "grade_name": (
            student.class_assigned.grade.name if student.class_assigned else None
        ),
        "registered_at": student.registered_at.isoformat(),
    }


def serialize_teacher(teacher):
    return {
        "id": teacher.pk,
        "first_name": teacher.first_name,
        "last_name": teacher.last_name,
        "full_name": teacher.full_name,
        "email": teacher.email,
        "phone": teacher.phone,
    }


def serialize_class(class_obj):
    return {
        "id": class_obj.pk,
        "name": class_obj.name,
        "room": class_obj.room,
        "grade_id": class_obj.grade_id,
        "grade_name": class_obj.grade.name,
        "teacher_id": class_obj.teacher_id,
        "teacher_name": class_obj.teacher.full_name if class_obj.teacher else None,
        "student_count": getattr(class_obj, "student_count", class_obj.students.count()),
    }


def serialize_grade(grade):
    return {
        "id": grade.pk,
        "name": grade.name,
        "max_capacity": grade.max_capacity,
        "class_count": getattr(grade, "class_count", grade.classes.count()),
        "student_count": getattr(grade, "student_count", 0),
    }


# Manage teachers

def create_teacher(data):
    teacher = Teacher.objects.create(
        first_name=_text(data, "first_name", "First name", required=True),
        last_name=_text(data, "last_name", "Last name", required=True),
        email=_email(data, "email", "Email"),
        phone=_text(data, "phone", "Phone"),
    )
    return teacher


def update_teacher(teacher, data):
    teacher.first_name = _text(data, "first_name", "First name", required=True)
    teacher.last_name = _text(data, "last_name", "Last name", required=True)
    teacher.email = _email(data, "email", "Email")
    teacher.phone = _text(data, "phone", "Phone")
    teacher.save()
    return teacher


# Manage grades

def create_grade(data):
    name = _text(data, "name", "Name", required=True)
    if Grade.objects.filter(name__iexact=name).exists():
        raise RegistrationError(
            "Please correct the highlighted fields.",
            {"name": "A grade with this name already exists."},
        )
    return Grade.objects.create(
        name=name,
        max_capacity=_integer(data, "max_capacity", "Maximum capacity", minimum=1),
    )


def update_grade(grade, data):
    name = _text(data, "name", "Name", required=True)
    if Grade.objects.filter(name__iexact=name).exclude(pk=grade.pk).exists():
        raise RegistrationError(
            "Please correct the highlighted fields.",
            {"name": "A grade with this name already exists."},
        )
    grade.name = name
    grade.max_capacity = _integer(
        data, "max_capacity", "Maximum capacity", minimum=1
    )
    grade.save()
    return grade


# Manage classes

def create_class(data):
    grade = _grade_from_data(data)
    teacher = _teacher_from_data(data)
    return Class.objects.create(
        name=_text(data, "name", "Class name", required=True),
        room=_text(data, "room", "Room"),
        grade=grade,
        teacher=teacher,
    )


def update_class(class_obj, data):
    class_obj.name = _text(data, "name", "Class name", required=True)
    class_obj.room = _text(data, "room", "Room")
    class_obj.grade = _grade_from_data(data)
    class_obj.teacher = _teacher_from_data(data)
    class_obj.save()
    return class_obj


def _grade_from_data(data):
    grade_id = data.get("grade_id")
    if grade_id in (None, ""):
        raise RegistrationError(
            "Please correct the highlighted fields.",
            {"grade_id": "Select a grade."},
        )
    try:
        return Grade.objects.get(pk=int(grade_id))
    except (Grade.DoesNotExist, TypeError, ValueError) as exc:
        raise RegistrationError(
            "Please correct the highlighted fields.",
            {"grade_id": "Select a valid grade."},
        ) from exc


def _teacher_from_data(data):
    teacher_id = data.get("teacher_id")
    if teacher_id in (None, ""):
        return None
    try:
        return Teacher.objects.get(pk=int(teacher_id))
    except (Teacher.DoesNotExist, TypeError, ValueError) as exc:
        raise RegistrationError(
            "Please correct the highlighted fields.",
            {"teacher_id": "Select a valid teacher."},
        ) from exc


def list_teachers():
    return Teacher.objects.all()


def list_grades():
    return Grade.objects.annotate(class_count=Count("classes", distinct=True))


def list_classes():
    return Class.objects.select_related("grade", "teacher").annotate(
        student_count=Count("students", distinct=True)
    )


def list_students():
    return Student.objects.select_related("class_assigned", "class_assigned__grade")
