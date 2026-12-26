"""The Registration application function.

It realizes the Registration application service and implements the two
configured application processes in order: Validate student data, then
Assign student class. A New student registered event triggers this flow.
"""
import logging
from datetime import date

from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.db import transaction

from .models import Class, Grade, Student

logger = logging.getLogger("greenwood.registration")


class RegistrationError(Exception):
    def __init__(self, message, errors=None):
        super().__init__(message)
        self.message = message
        self.errors = errors or {}


def _require(data, field, label):
    value = str(data.get(field, "") or "").strip()
    if not value:
        raise RegistrationError(
            "Please correct the highlighted fields.",
            {field: f"{label} is required."},
        )
    return value


def _clean_email(data, field, label):
    value = _require(data, field, label)
    try:
        validate_email(value)
    except DjangoValidationError as exc:
        raise RegistrationError(
            "Please correct the highlighted fields.",
            {field: f"Enter a valid email address for {label.lower()}."},
        ) from exc
    return value.lower()


def _class_capacity_error(class_obj, exclude_student_id=None):
    grade = class_obj.grade
    enrolled = Student.objects.filter(class_assigned__grade=grade)
    if exclude_student_id is not None:
        enrolled = enrolled.exclude(pk=exclude_student_id)
    if enrolled.count() >= grade.max_capacity:
        raise RegistrationError(
            "The selected grade is at capacity.",
            {
                "class_assigned_id": (
                    f"{grade.name} has reached its maximum capacity of "
                    f"{grade.max_capacity} students."
                )
            },
        )


def validate_student_data(data, exclude_student_id=None):
    """Validate student data before the student is persisted."""
    errors = {}
    cleaned = {}

    for field, label in (
        ("first_name", "First name"),
        ("last_name", "Last name"),
        ("guardian_name", "Guardian name"),
        ("guardian_phone", "Guardian phone"),
    ):
        try:
            cleaned[field] = _require(data, field, label)
        except RegistrationError as exc:
            errors.update(exc.errors)

    for field, label in (
        ("guardian_email", "Guardian email"),
    ):
        try:
            cleaned[field] = _clean_email(data, field, label)
        except RegistrationError as exc:
            errors.update(exc.errors)

    dob_raw = str(data.get("date_of_birth", "") or "").strip()
    if not dob_raw:
        errors["date_of_birth"] = "Date of birth is required."
    else:
        try:
            dob = date.fromisoformat(dob_raw)
        except ValueError:
            errors["date_of_birth"] = "Enter a valid date of birth (YYYY-MM-DD)."
        else:
            if dob > date.today():
                errors["date_of_birth"] = "Date of birth cannot be in the future."
            else:
                cleaned["date_of_birth"] = dob

    cleaned["address"] = str(data.get("address", "") or "").strip()

    class_raw = data.get("class_assigned_id", data.get("class_assigned"))
    class_obj = None
    if class_raw in (None, ""):
        errors["class_assigned_id"] = "Select a class for the student."
    else:
        try:
            class_obj = Class.objects.select_related("grade").get(pk=int(class_raw))
        except (Class.DoesNotExist, TypeError, ValueError):
            errors["class_assigned_id"] = "Select a valid class."
        else:
            try:
                _class_capacity_error(class_obj, exclude_student_id)
            except RegistrationError as exc:
                errors.update(exc.errors)

    if errors:
        raise RegistrationError("Please correct the highlighted fields.", errors)

    cleaned["class_assigned"] = class_obj
    return cleaned


def assign_student_class(student, class_obj):
    """The Assign student class application process."""
    _class_capacity_error(class_obj, student.pk)
    student.class_assigned = class_obj
    student.save(update_fields=["class_assigned"])
    return student


@transaction.atomic
def register_student(data):
    """Register new student: validate student data, then assign student class."""
    cleaned = validate_student_data(data)
    class_obj = cleaned.pop("class_assigned")
    student = Student.objects.create(**cleaned)
    assign_student_class(student, class_obj)
    logger.info(
        "New student registered",
        extra={"student_id": student.pk, "class_id": class_obj.pk},
    )
    return student


@transaction.atomic
def update_student(student, data):
    cleaned = validate_student_data(data, exclude_student_id=student.pk)
    class_obj = cleaned.pop("class_assigned")
    for field, value in cleaned.items():
        setattr(student, field, value)
    student.class_assigned = class_obj
    student.save()
    return student
