from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework import status, generics, serializers
from rest_framework.filters import SearchFilter, OrderingFilter

from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema, OpenApiResponse

from .models import Task, Workspace, Project, Membership
from .serializers import TaskSerializer, WorkspaceSerializer, ProjectSerializer, WorkspaceMemberSerializer
from .permissions import ProjectRolePermission, TaskRolePermission

class HealthCheckSerializer(serializers.Serializer):
    status = serializers.CharField()
    service = serializers.CharField()
    message = serializers.CharField()


@extend_schema(
    responses={
        200: OpenApiResponse(
            response=HealthCheckSerializer,
            description="TaskFlow API health status",
        )
    }
)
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


class TaskListCreateView(generics.ListCreateAPIView):
    serializer_class = TaskSerializer
    permission_classes = [TaskRolePermission]

    filter_backends = [
        DjangoFilterBackend,
        SearchFilter,
        OrderingFilter,
    ]

    # Exact-match filtering
    filterset_fields = [
        "status",
        "priority",
        "project",
        "assignee",
    ]

    # Search task title and description
    search_fields = [
        "title",
        "description",
    ]

    # Fields users can sort by
    ordering_fields = [
        "created_at",
        "updated_at",
        "due_date",
        "priority",
        "status",
        "title",
    ]

    ordering = ["-created_at"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Task.objects.none()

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
            'project', 'project__workspace', 'created_by', 'assignee', 
        ).distinct()

class WorkspaceListCreateView(generics.ListCreateAPIView):
    serializer_class=WorkspaceSerializer
    permission_classes=[IsAuthenticated]

    def get_queryset(self):
        return Workspace.objects.filter(
            memberships__user=self.request.user
        ).distinct().order_by('id')
    
    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

class WorkspaceDetailView(generics.RetrieveAPIView):
    serializer_class=WorkspaceSerializer
    permission_classes=[IsAuthenticated]

    def get_queryset(self):
        return Workspace.objects.filter(
            memberships__user=self.request.user
        ).distinct()

class ProjectListCreateView(generics.ListCreateAPIView):
    serializer_class=ProjectSerializer
    permission_classes=[ProjectRolePermission]
    
    def get_queryset(self):
        return Project.objects.filter(
            workspace__memberships__user=self.request.user
        ).select_related(
            'workspace', 'created_by'
        ).distinct().order_by('id')
    
    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

class ProjectDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class=ProjectSerializer
    permission_classes=[ProjectRolePermission]

    def get_queryset(self):
        return Project.objects.filter(
            workspace__memberships__user=self.request.user
        ).select_related(
            'workspace', 'created_by'
        ).distinct()


class WorkspaceMembersView(generics.ListAPIView):
    serializer_class = WorkspaceMemberSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        workspace_id = self.kwargs["pk"]

        # Only members of this workspace can view its members.
        is_member = Membership.objects.filter(
            workspace_id=workspace_id,
            user=self.request.user,
        ).exists()

        if not is_member:
            return Membership.objects.none()

        return Membership.objects.filter(
            workspace_id=workspace_id
        ).select_related("user").order_by("id")
