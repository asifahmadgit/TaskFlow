
from django.db import transaction
from django.shortcuts import get_object_or_404

from rest_framework import generics, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from .models import Task, Workspace, Project, Membership
from .serializers import (
    TaskSerializer,
    WorkspaceSerializer,
    ProjectSerializer,
    WorkspaceMemberSerializer,
    WorkspaceMemberCreateSerializer,
)
from .permissions import ProjectRolePermission, TaskRolePermission


@api_view(["GET"])
@permission_classes([AllowAny])
def health_check(request):
    return Response(
        {
            "status": "healthy",
            "service": "TaskFlow Api",
            "message": "TaskFlow is running successfully",
        },
        status=status.HTTP_200_OK,
    )


# ---------------- TASKS ----------------

class TaskListCreateView(generics.ListCreateAPIView):
    serializer_class = TaskSerializer
    permission_classes = [TaskRolePermission]

    def get_queryset(self):
        return Task.objects.filter(
            project__workspace__memberships__user=self.request.user
        ).select_related(
            "project",
            "project__workspace",
            "created_by",
            "assignee",
        ).distinct()

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class TaskDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = TaskSerializer
    permission_classes = [TaskRolePermission]

    def get_queryset(self):
        return Task.objects.filter(
            project__workspace__memberships__user=self.request.user
        ).select_related(
            "project",
            "project__workspace",
            "created_by",
            "assignee",
        ).distinct()


# ---------------- WORKSPACES ----------------

class WorkspaceListCreateView(generics.ListCreateAPIView):
    serializer_class = WorkspaceSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Workspace.objects.filter(
            memberships__user=self.request.user
        ).distinct().order_by("id")

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class WorkspaceDetailView(generics.RetrieveAPIView):
    serializer_class = WorkspaceSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Workspace.objects.filter(
            memberships__user=self.request.user
        ).distinct()


# ---------------- PROJECTS ----------------

class ProjectListCreateView(generics.ListCreateAPIView):
    serializer_class = ProjectSerializer
    permission_classes = [ProjectRolePermission]

    def get_queryset(self):
        return Project.objects.filter(
            workspace__memberships__user=self.request.user
        ).select_related(
            "workspace",
            "created_by",
        ).distinct().order_by("id")

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class ProjectDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ProjectSerializer
    permission_classes = [ProjectRolePermission]

    def get_queryset(self):
        return Project.objects.filter(
            workspace__memberships__user=self.request.user
        ).select_related(
            "workspace",
            "created_by",
        ).distinct()


# ---------------- WORKSPACE MEMBERS ----------------

class WorkspaceMembersView(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated]

    def get_workspace(self):
        workspace = get_object_or_404(
            Workspace,
            pk=self.kwargs["pk"],
        )

        requester_membership = Membership.objects.filter(
            workspace=workspace,
            user=self.request.user,
        ).first()

        if requester_membership is None:
            raise PermissionDenied(
                "You are not a member of this workspace."
            )

        return workspace, requester_membership

    def get_queryset(self):
        workspace, _ = self.get_workspace()

        return Membership.objects.filter(
            workspace=workspace
        ).select_related("user").order_by("id")

    def get_serializer_class(self):
        if self.request.method == "POST":
            return WorkspaceMemberCreateSerializer

        return WorkspaceMemberSerializer

    def get_serializer_context(self):
        context = super().get_serializer_context()

        workspace, _ = self.get_workspace()
        context["workspace"] = workspace

        return context

    def perform_create(self, serializer):
        workspace, requester_membership = self.get_workspace()

        if requester_membership.role not in (
            Membership.Role.OWNER,
            Membership.Role.MANAGER,
        ):
            raise PermissionDenied(
                "Only owners and managers can add workspace members."
            )

        requested_role = serializer.validated_data["role"]

        if (
            requester_membership.role == Membership.Role.MANAGER
            and requested_role != Membership.Role.MEMBER
        ):
            raise PermissionDenied(
                "Managers can only add members with the MEMBER role."
            )

        return serializer.save(workspace=workspace)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        membership = self.perform_create(serializer)
        response_serializer = WorkspaceMemberSerializer(membership)
        headers = self.get_success_headers(response_serializer.data)
        return Response(
            response_serializer.data,
            status=status.HTTP_201_CREATED,
            headers=headers,
        )


class WorkspaceMemberDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = WorkspaceMemberSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def get_workspace_and_requester(self):
        workspace = get_object_or_404(
            Workspace,
            pk=self.kwargs["pk"],
        )

        requester_membership = Membership.objects.filter(
            workspace=workspace,
            user=self.request.user,
        ).first()

        if requester_membership is None:
            raise PermissionDenied(
                "You are not a member of this workspace."
            )

        return workspace, requester_membership

    def get_queryset(self):
        workspace, _ = self.get_workspace_and_requester()

        return Membership.objects.filter(
            workspace=workspace
        ).select_related("user")

    def get_object(self):
        return get_object_or_404(
            self.get_queryset(),
            pk=self.kwargs["member_id"],
        )

    def patch(self, request, *args, **kwargs):
        workspace, requester = self.get_workspace_and_requester()

        if requester.role != Membership.Role.OWNER:
            raise PermissionDenied(
                "Only the workspace owner can change member roles."
            )

        member = self.get_object()

        if member.role == Membership.Role.OWNER:
            raise PermissionDenied(
                "The owner's role cannot be changed here."
            )

        new_role = request.data.get("role")

        if new_role not in (
            Membership.Role.MANAGER,
            Membership.Role.MEMBER,
        ):
            return Response(
                {"role": "Choose MANAGER or MEMBER."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        member.role = new_role
        member.save(update_fields=["role"])

        return Response(
            WorkspaceMemberSerializer(member).data,
            status=status.HTTP_200_OK,
        )

    def delete(self, request, *args, **kwargs):
        workspace, requester = self.get_workspace_and_requester()
        member = self.get_object()

        if member.role == Membership.Role.OWNER:
            raise PermissionDenied(
                "A workspace owner cannot be removed through this endpoint."
            )

        if requester.role == Membership.Role.MANAGER:
            if member.role != Membership.Role.MEMBER:
                raise PermissionDenied(
                    "Managers can only remove regular members."
                )
        elif requester.role != Membership.Role.OWNER:
            raise PermissionDenied(
                "Only owners and managers can remove workspace members."
            )

        member.delete()

        return Response(
            {"detail": "Workspace member removed successfully."},
            status=status.HTTP_200_OK,
        )
