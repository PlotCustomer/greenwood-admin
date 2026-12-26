from django.urls import path

from . import views

urlpatterns = [
    path("", views.index, name="index"),
    path("api/health/", views.health, name="health"),
    path("api/registration/", views.registration_view, name="registration"),
    path("api/students/", views.students_view, name="students"),
    path("api/students/<int:pk>/", views.student_detail_view, name="student-detail"),
    path("api/teachers/", views.teachers_view, name="teachers"),
    path("api/teachers/<int:pk>/", views.teacher_detail_view, name="teacher-detail"),
    path("api/grades/", views.grades_view, name="grades"),
    path("api/grades/<int:pk>/", views.grade_detail_view, name="grade-detail"),
    path("api/classes/", views.classes_view, name="classes"),
    path("api/classes/<int:pk>/", views.class_detail_view, name="class-detail"),
]
