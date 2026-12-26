"""The Transfer application function.

It realizes the Transfer application service (serving the Student Transfer
business function) for the Greenwood Admin component.

Transfer promoted runs Select promoted students and follows the modelled flows:
students with a next grade follow Assign next student class, while students in
the final year ("final year?") follow Remove class assignment (graduating them).
Transfer leaving runs Select leaving student followed by Remove class
assignment. Removing a class assignment never deletes the student record.
"""
import logging
import re

from django.db import transaction
from django.db.models import Count

from .models import Class, Grade, Student
from .registration import RegistrationError, assign_student_class

logger = logging.getLogger("greenwood.transfer")

_PRE_GRADE_NAMES = {
    "k",
    "kindergarten",
    "kindergarden",
    "pre-k",
    "prek",
    "prep",
    "reception",
}


def _natural_name_key(name):
    parts = []
    for part in re.split(r"(\d+)", name.lower()):
        if not part:
            continue
        parts.append((0, int(part), "") if part.isdigit() else (1, 0, part))
    return tuple(parts)


def _grade_sort_key(grade):
    """Order grades along the school progression (Grade 1 .. Grade 10)."""
    name = grade.name.strip().lower()
    if name in _PRE_GRADE_NAMES:
        return (0, 0, _natural_name_key(name))
    match = re.search(r"\d+", name)
    if match:
        return (0, int(match.group()), _natural_name_key(name))
    return (1, 0, _natural_name_key(name))


def ordered_grades():
    """All grades ordered from the lowest grade to the final year."""
    return sorted(Grade.objects.all(), key=_grade_sort_key)


def next_grade(grade, grades=None):
    """The grade after ``grade`` in progression order, or None in the final year."""
    sequence = grades if grades is not None else ordered_grades()
    for index, item in enumerate(sequence):
        if item.pk == grade.pk:
            if index + 1 < len(sequence):
                return sequence[index + 1]
            return None
    return None


def is_final_year(grade, grades=None):
    return next_grade(grade, grades) is None


def grade_progression():
    """Grades in progression order annotated with next grade and final-year flag."""
    sequence = ordered_grades()
    return [
        {
            "id": grade.pk,
            "name": grade.name,
            "order": index + 1,
            "next_grade_id": (
                sequence[index + 1].pk if index + 1 < len(sequence) else None
            ),
            "next_grade_name": (
                sequence[index + 1].name if index + 1 < len(sequence) else None
            ),
            "is_final_year": index + 1 >= len(sequence),
            "max_capacity": grade.max_capacity,
        }
        for index, grade in enumerate(sequence)
    ]


def _parse_ids(raw, field, label):
    if isinstance(raw, (int, str)) and not isinstance(raw, bool):
        values = [raw]
    elif isinstance(raw, (list, tuple)):
        values = list(raw)
    else:
        raise RegistrationError(
            "Please correct the highlighted fields.",
            {field: f"{label} must be a list of student ids."},
        )

    ids = []
    for item in values:
        if isinstance(item, bool):
            raise RegistrationError(
                "Please correct the highlighted fields.",
                {field: f"{label} must contain valid student ids."},
            )
        try:
            student_id = int(str(item).strip())
        except (TypeError, ValueError) as exc:
            raise RegistrationError(
                "Please correct the highlighted fields.",
                {field: f"{label} must contain valid student ids."},
            ) from exc
        if student_id <= 0:
            raise RegistrationError(
                "Please correct the highlighted fields.",
                {field: f"{label} must contain valid student ids."},
            )
        if student_id not in ids:
            ids.append(student_id)
    return ids


def _students_by_ids(ids, field):
    students_map = {
        student.pk: student
        for student in Student.objects.select_related(
            "class_assigned", "class_assigned__grade"
        ).filter(pk__in=ids)
    }
    missing = [student_id for student_id in ids if student_id not in students_map]
    if missing:
        raise RegistrationError(
            "Please correct the highlighted fields.",
            {field: f"No student exists with id {missing[0]}."},
        )
    return [students_map[student_id] for student_id in ids]


def select_promoted_students(data):
    """The Select promoted students application process.

    Accepts explicit ``student_ids`` (or a single ``student_id``), or a source
    ``class_id``/``class_assigned_id`` or ``grade_id`` whose assigned students
    are selected.
    """
    raw_ids = data.get("student_ids")
    field = "student_ids"
    if raw_ids in (None, ""):
        raw_ids = None
        if data.get("student_id") not in (None, ""):
            raw_ids = data.get("student_id")
            field = "student_id"
        elif data.get("students") not in (None, ""):
            raw_ids = data.get("students")

    if raw_ids is not None:
        ids = _parse_ids(raw_ids, field, "Students")
        if not ids:
            raise RegistrationError(
                "Select at least one student to promote.",
                {field: "Select at least one student to promote."},
            )
        return _students_by_ids(ids, field)

    class_raw = data.get("class_id", data.get("class_assigned_id"))
    if class_raw not in (None, ""):
        try:
            class_obj = Class.objects.select_related("grade").get(pk=int(class_raw))
        except (Class.DoesNotExist, TypeError, ValueError) as exc:
            raise RegistrationError(
                "Please correct the highlighted fields.",
                {"class_id": "Select a valid class."},
            ) from exc
        students = list(
            Student.objects.select_related(
                "class_assigned", "class_assigned__grade"
            ).filter(class_assigned=class_obj)
        )
        if not students:
            raise RegistrationError(
                "No students are assigned to the selected class.",
                {"class_id": f"There are no students in {class_obj.name} to promote."},
            )
        return students

    grade_raw = data.get("grade_id")
    if grade_raw not in (None, ""):
        try:
            grade = Grade.objects.get(pk=int(grade_raw))
        except (Grade.DoesNotExist, TypeError, ValueError) as exc:
            raise RegistrationError(
                "Please correct the highlighted fields.",
                {"grade_id": "Select a valid grade."},
            ) from exc
        students = list(
            Student.objects.select_related(
                "class_assigned", "class_assigned__grade"
            ).filter(class_assigned__grade=grade)
        )
        if not students:
            raise RegistrationError(
                "No students are assigned to the selected grade.",
                {"grade_id": f"There are no students in {grade.name} to promote."},
            )
        return students

    raise RegistrationError(
        "Select students to promote.",
        {"student_ids": "Select students, a class or a grade to promote."},
    )


def select_leaving_students(data):
    """The Select leaving student application process."""
    raw_ids = data.get("student_ids")
    field = "student_ids"
    single = data.get("student_id")
    ids = []
    if raw_ids not in (None, ""):
        ids.extend(_parse_ids(raw_ids, field, "Students"))
    if single not in (None, ""):
        for student_id in _parse_ids(single, "student_id", "Student"):
            if student_id not in ids:
                ids.append(student_id)

    if not ids:
        raise RegistrationError(
            "Select a student to transfer out.",
            {"student_ids": "Select at least one student."},
        )
    return _students_by_ids(ids, field)


def remove_class_assignment(student):
    """The Remove class assignment application process.

    Clears the student's class without deleting the student record.
    """
    if student.class_assigned_id is not None:
        student.class_assigned = None
        student.save(update_fields=["class_assigned"])
    return student


def _target_class_from_data(data):
    raw = data.get("target_class_id", data.get("target_class"))
    if raw in (None, ""):
        return None
    try:
        return Class.objects.select_related("grade").get(pk=int(raw))
    except (Class.DoesNotExist, TypeError, ValueError) as exc:
        raise RegistrationError(
            "Please correct the highlighted fields.",
            {"target_class_id": "Select a valid target class."},
        ) from exc


def _balanced_target_classes(target_grade, count, requested_class=None):
    """Pick target classes for ``count`` students in ``target_grade``.

    Distributes students over the classes in the next grade starting from the
    least occupied classes, unless an explicit target class was requested.
    """
    classes = list(
        Class.objects.filter(grade=target_grade)
        .select_related("grade")
        .annotate(student_count=Count("students"))
        .order_by("name", "pk")
    )
    if requested_class is not None and all(c.pk != requested_class.pk for c in classes):
        raise RegistrationError(
            "Please correct the highlighted fields.",
            {
                "target_class_id": (
                    f"{requested_class.name} is not a class in {target_grade.name}."
                )
            },
        )
    if not classes:
        raise RegistrationError(
            f"No class exists in {target_grade.name} to assign promoted students to.",
            {
                "target_class_id": (
                    f"Create a class in {target_grade.name} before promoting students to it."
                )
            },
        )

    if requested_class is not None:
        return [requested_class] * count

    loads = {item.pk: item.student_count for item in classes}
    chosen = []
    for _ in range(count):
        target = min(classes, key=lambda c: (loads[c.pk], c.name.lower(), c.pk))
        chosen.append(target)
        loads[target.pk] += 1
    return chosen


def assign_next_student_class(student, target_class=None, grades=None):
    """The Assign next student class application process for promotion.

    Assigns ``student`` to a class in the next grade, enforcing the grade
    capacity rules shared with Registration.
    """
    if student.class_assigned_id is None:
        raise RegistrationError(
            "The student has no current class assignment to promote.",
            {"student_ids": f"{student.full_name} does not have a class assigned."},
        )
    sequence = grades if grades is not None else ordered_grades()
    target_grade = next_grade(student.class_assigned.grade, sequence)
    if target_grade is None:
        raise RegistrationError(
            f"{student.class_assigned.grade.name} is the final year and has no next grade.",
            {
                "grade_id": (
                    "Final year students are graduated by removing their class assignment."
                )
            },
        )
    if target_class is None:
        target_class = _balanced_target_classes(target_grade, 1)[0]
    elif target_class.grade_id != target_grade.pk:
        raise RegistrationError(
            "Please correct the highlighted fields.",
            {
                "target_class_id": (
                    f"Select a class in {target_grade.name} (the next grade after "
                    f"{student.class_assigned.grade.name})."
                )
            },
        )
    return assign_student_class(student, target_class)


@transaction.atomic
def transfer_promoted(data):
    """The Transfer promoted application function.

    Selects the promoted students, then assigns each to the next grade's class
    unless they are in the final year, in which case their class assignment is
    removed (Transfer out graduated students).
    """
    students = select_promoted_students(data)
    sequence = ordered_grades()
    requested_target = _target_class_from_data(data)
    grades_map = {grade.pk: grade for grade in sequence}

    for student in students:
        if student.class_assigned_id is None:
            raise RegistrationError(
                "Only students currently assigned to a class can be promoted.",
                {
                    "student_ids": (
                        f"{student.full_name} has no class assigned."
                    )
                },
            )
        grade = grades_map.get(student.class_assigned.grade_id)
        if grade is None:
            grade = student.class_assigned.grade
            sequence.append(grade)
            sequence.sort(key=_grade_sort_key)
            grades_map[grade.pk] = grade

    non_final = [
        student
        for student in students
        if next_grade(grades_map[student.class_assigned.grade_id], sequence)
        is not None
    ]

    # Group non-final students by target grade so students are distributed
    # evenly over the target grade's classes (handles mixed source grades too).
    allocations = {}
    for student in non_final:
        current_grade = grades_map[student.class_assigned.grade_id]
        target_grade = next_grade(current_grade, sequence)
        allocations.setdefault(target_grade.pk, (target_grade, []))[1].append(student)

    assignments = {}
    for key, (target_grade, members) in allocations.items():
        targets = _balanced_target_classes(target_grade, len(members), requested_target)
        for member, target in zip(members, targets):
            assignments[member.pk] = target

    promoted = []
    graduated = []
    for student in students:
        current_grade = grades_map[student.class_assigned.grade_id]
        if next_grade(current_grade, sequence) is None:
            remove_class_assignment(student)
            graduated.append(student)
        else:
            target = assignments[student.pk]
            assign_next_student_class(student, target, sequence)
            promoted.append(student)

    # Re-fetch with class and grade relations populated for serialization.
    all_changed = promoted + graduated
    refreshed = {
        s.pk: s
        for s in Student.objects.select_related("class_assigned", "class_assigned__grade")
        .filter(pk__in=[s.pk for s in all_changed])
    }
    promoted = [refreshed[s.pk] for s in promoted]
    graduated = [refreshed[s.pk] for s in graduated]

    logger.info(
        "Transfer promoted completed",
        extra={"promoted": len(promoted), "graduated": len(graduated)},
    )
    return {"promoted": promoted, "graduated": graduated}


@transaction.atomic
def transfer_leaving(data):
    """The Transfer leaving application function.

    Selects the leaving students and removes their class assignment
    (Transfer out leaving students), keeping their student records.
    """
    students = select_leaving_students(data)
    for student in students:
        remove_class_assignment(student)
    refreshed = {
        s.pk: s
        for s in Student.objects.select_related("class_assigned", "class_assigned__grade")
        .filter(pk__in=[s.pk for s in students])
    }
    leaving = [refreshed[s.pk] for s in students]
    logger.info("Transfer leaving completed", extra={"leaving": len(leaving)})
    return leaving
