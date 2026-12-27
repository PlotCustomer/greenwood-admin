from django.contrib import admin

from .models import (
    AuditEvent,
    Class,
    Grade,
    GradeCapacity,
    Student,
    Teacher,
    TeacherClass,
    YearPlan,
)


@admin.register(Grade)
class GradeAdmin(admin.ModelAdmin):
    list_display = ("name", "max_capacity")


@admin.register(Teacher)
class TeacherAdmin(admin.ModelAdmin):
    list_display = ("first_name", "last_name", "email", "phone")


@admin.register(Class)
class ClassAdmin(admin.ModelAdmin):
    list_display = ("name", "grade", "room")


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


@admin.register(AuditEvent)
class AuditEventAdmin(admin.ModelAdmin):
    list_display = ("created_at", "action", "username", "scope", "success", "ip_address")
    list_filter = ("action", "scope", "success")
    search_fields = ("username", "detail")
    readonly_fields = (
        "user",
        "username",
        "action",
        "scope",
        "success",
        "detail",
        "ip_address",
        "created_at",
    )

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
