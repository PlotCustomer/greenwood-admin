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
    teacher = models.ForeignKey(
        Teacher,
        on_delete=models.SET_NULL,
        related_name="classes",
        null=True,
        blank=True,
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
