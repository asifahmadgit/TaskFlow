
from django.urls import path

from .views import (
    health_check,
    TaskListCreateView,
    TaskDetailView,
    WorkspaceListCreateView,
    WorkspaceDetailView,
    ProjectListCreateView,
    ProjectDetailView,
    WorkspaceMembersView,
    WorkspaceMemberDetailView,
)

urlpatterns = [
    path("health/", health_check, name="health-check"),

    path("tasks/", TaskListCreateView.as_view(), name="task-list-create"),
    path("tasks/<int:pk>/", TaskDetailView.as_view(), name="task-detail"),

    path("workspaces/", WorkspaceListCreateView.as_view(),
         name="workspace-list-create"),
    path("workspaces/<int:pk>/", WorkspaceDetailView.as_view(),
         name="workspace-detail"),

    path("workspaces/<int:pk>/members/",
         WorkspaceMembersView.as_view(), name="workspace-members"),

    path(
        "workspaces/<int:pk>/members/<int:member_id>/",
        WorkspaceMemberDetailView.as_view(),
        name="workspace-member-detail",
    ),

    path("projects/", ProjectListCreateView.as_view(),
         name="project-list-create"),
    path("projects/<int:pk>/", ProjectDetailView.as_view(),
         name="project-detail"),
]
