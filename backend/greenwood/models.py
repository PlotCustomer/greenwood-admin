from django.core.validators import MinValueValidator
from django.db import models


class Grade(models.Model):
    name = models.CharField(max_length=80, unique=True)
    max_capacity = models.PositiveIntegerField(default=30, validators=[MinValueValidator(1)])

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class Teacher(models.Model):
    first_name = models.CharField(max_length=80)
    last_name = models.CharField(max_length=80)
    email = models.EmailField(unique=True)
    phone = models.CharField(max_length=40, blank=True)

    class Meta:
        ordering = ["last_name", "first_name"]

    @property
    def full_name(self):
        return f"{self.first_name} {self.last_name}".strip()

    def __str__(self):
        return self.full_name


class Class(models.Model):
    name = models.CharField(max_length=120)
    room = models.CharField(max_length=40, blank=True)
    grade = models.ForeignKey(
        Grade,
        on_delete=models.CASCADE,
        related_name="classes",
    )

    class Meta:
        ordering = ["grade__name", "name"]
        verbose_name_plural = "classes"

    def __str__(self):
        return self.name


class Student(models.Model):
    first_name = models.CharField(max_length=80)
    last_name = models.CharField(max_length=80)
    date_of_birth = models.DateField()
    guardian_name = models.CharField(max_length=160)
    guardian_email = models.EmailField()
    guardian_phone = models.CharField(max_length=40)
    address = models.CharField(max_length=255, blank=True)
    class_assigned = models.ForeignKey(
        Class,
        on_delete=models.SET_NULL,
        related_name="students",
        null=True,
        blank=True,
    )
    registered_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["last_name", "first_name"]

    @property
    def full_name(self):
        return f"{self.first_name} {self.last_name}".strip()

    def __str__(self):
        return self.full_name


class YearPlan(models.Model):
    """A school year plan aggregating teacher class assignments and grade capacities."""

    name = models.CharField(max_length=120, unique=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class TeacherClass(models.Model):
    """A teacher assigned to a class within a year plan."""

    year_plan = models.ForeignKey(
        YearPlan,
        on_delete=models.CASCADE,
        related_name="teacher_classes",
    )
    class_assigned = models.ForeignKey(
        Class,
        on_delete=models.CASCADE,
        related_name="teacher_class_assignments",
    )
    teacher = models.ForeignKey(
        Teacher,
        on_delete=models.CASCADE,
        related_name="teacher_class_assignments",
    )

    class Meta:
        ordering = [
            "class_assigned__grade__name",
            "class_assigned__name",
            "teacher__last_name",
            "teacher__first_name",
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["year_plan", "class_assigned", "teacher"],
                name="unique_year_plan_class_teacher",
            )
        ]

    def __str__(self):
        return f"{self.class_assigned} — {self.teacher}"


class GradeCapacity(models.Model):
    """The capacity planned for a grade within a year plan."""

    year_plan = models.ForeignKey(
        YearPlan,
        on_delete=models.CASCADE,
        related_name="grade_capacities",
    )
    grade = models.ForeignKey(
        Grade,
        on_delete=models.CASCADE,
        related_name="year_plan_capacities",
    )
    capacity = models.PositiveIntegerField(
        default=30,
        validators=[MinValueValidator(1)],
    )

    class Meta:
        ordering = ["grade__name"]
        constraints = [
            models.UniqueConstraint(
                fields=["year_plan", "grade"],
                name="unique_year_plan_grade_capacity",
            )
        ]

    def __str__(self):
        return f"{self.grade.name}: {self.capacity}"


class AuditEvent(models.Model):
    """Audit trail entry for authentication and scoped authority decisions."""

    user = models.ForeignKey(
        "auth.User",
        on_delete=models.SET_NULL,
        related_name="greenwood_audit_events",
        null=True,
        blank=True,
    )
    username = models.CharField(max_length=150, blank=True)
    action = models.CharField(max_length=64)
    scope = models.CharField(max_length=64, default="authentication")
    success = models.BooleanField(default=True)
    detail = models.TextField(blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.created_at:%Y-%m-%d %H:%M:%S} {self.action} {self.username}"
