from django.contrib import admin

from .models import Class, Grade, Student, Teacher


@admin.register(Grade)
class GradeAdmin(admin.ModelAdmin):
    list_display = ("name", "max_capacity")


@admin.register(Teacher)
class TeacherAdmin(admin.ModelAdmin):
    list_display = ("first_name", "last_name", "email", "phone")


@admin.register(Class)
class ClassAdmin(admin.ModelAdmin):
    list_display = ("name", "grade", "teacher", "room")


@admin.register(Student)
class StudentAdmin(admin.ModelAdmin):
    list_display = (
        "first_name",
        "last_name",
        "class_assigned",
        "guardian_name",
        "guardian_email",
    )
