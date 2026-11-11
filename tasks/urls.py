from django.urls import path
from .views import (
    ProjectDetailView,
    ProjectListCreateView,
    TaskListCreateView,
    WorkspaceListCreateView,
    WorkspaceMembersView,
    health_check,
    TaskDetailView,
    WorkspaceDetailView,
)
from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView,
    TokenVerifyView,
)
urlpatterns = [
    path("health/", health_check, name='health-check'),
    path("tasks/", TaskListCreateView.as_view(),
          name='task-list-create'),
    path("tasks/<int:pk>/", TaskDetailView.as_view(),
          name="task-detail"),
    path("workspaces/", WorkspaceListCreateView.as_view(),
          name="workspace-list-create"),
    path("workspaces/<int:pk>/", WorkspaceDetailView.as_view(),
          name="workspace-detail"),
    path("projects/", ProjectListCreateView.as_view(),
          name="project-list-create"),
    path("projects/<int:pk>/", ProjectDetailView.as_view(),
          name="project-detail"),
    path("token/", TokenObtainPairView.as_view(),
         name="token-obtain-pair"),
    path("token/refresh/", TokenRefreshView.as_view(), 
         name="token-refresh"),
    path("token/verify/", TokenVerifyView.as_view(), 
         name="token-verify"),
    path(
    "workspaces/<int:pk>/members/",
    WorkspaceMembersView.as_view(),
    name="workspace-members",
),
]