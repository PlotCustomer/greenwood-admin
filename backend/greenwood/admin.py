from django.contrib import admin

from .models import Class, Grade, GradeCapacity, Student, Teacher, TeacherClass, YearPlan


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


@admin.register(YearPlan)
class YearPlanAdmin(admin.ModelAdmin):
    list_display = ("name",)


@admin.register(TeacherClass)
class TeacherClassAdmin(admin.ModelAdmin):
    list_display = ("year_plan", "class_assigned", "teacher")


@admin.register(GradeCapacity)
class GradeCapacityAdmin(admin.ModelAdmin):
    list_display = ("year_plan", "grade", "capacity")
