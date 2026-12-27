from django.urls import path

from . import auth_views, views

urlpatterns = [
    path("", views.index, name="index"),
    path("api/health/", views.health, name="health"),
    path("api/auth/login/", auth_views.auth_login_view, name="api-auth-login"),
    path("api/auth/logout/", auth_views.auth_logout_view, name="api-auth-logout"),
    path("api/auth/me/", auth_views.auth_me_view, name="api-auth-me"),
    path("api/auth/password/", auth_views.auth_password_view, name="api-auth-password"),
    path("api/audit-events/", auth_views.audit_events_view, name="audit-events"),
    path("api/registration/", views.registration_view, name="registration"),
    path("api/students/", views.students_view, name="students"),
    path("api/students/<int:pk>/", views.student_detail_view, name="student-detail"),
    path("api/teachers/", views.teachers_view, name="teachers"),
    path("api/teachers/<int:pk>/", views.teacher_detail_view, name="teacher-detail"),
    path("api/grades/", views.grades_view, name="grades"),
    path("api/grades/<int:pk>/", views.grade_detail_view, name="grade-detail"),
    path("api/classes/", views.classes_view, name="classes"),
    path("api/classes/<int:pk>/", views.class_detail_view, name="class-detail"),
    path("api/year-plans/", views.year_plans_view, name="year-plans"),
    path("api/year-plans/<int:pk>/", views.year_plan_detail_view, name="year-plan-detail"),
    path(
        "api/year-plans/<int:pk>/teacher-classes/",
        views.year_plan_teacher_classes_view,
        name="year-plan-teacher-classes",
    ),
    path(
        "api/year-plans/<int:pk>/grade-capacities/",
        views.year_plan_grade_capacities_view,
        name="year-plan-grade-capacities",
    ),
    path("api/teacher-classes/", views.teacher_classes_view, name="teacher-classes"),
    path(
        "api/teacher-classes/<int:pk>/",
        views.teacher_class_detail_view,
        name="teacher-class-detail",
    ),
    path("api/grade-capacities/", views.grade_capacities_view, name="grade-capacities"),
    path("api/transfer/", views.transfer_overview_view, name="transfer-overview"),
    path(
        "api/transfer/promoted/",
        views.transfer_promoted_view,
        name="transfer-promoted",
    ),
    path(
        "api/transfer/promote/",
        views.transfer_promoted_view,
        name="transfer-promote",
    ),
    path(
        "api/transfer/leaving/",
        views.transfer_leaving_view,
        name="transfer-leaving",
    ),
    path(
        "api/transfer/leave/",
        views.transfer_leaving_view,
        name="transfer-leave",
    ),
    path(
        "api/grade-capacities/<int:pk>/",
        views.grade_capacity_detail_view,
        name="grade-capacity-detail",
    ),
]
