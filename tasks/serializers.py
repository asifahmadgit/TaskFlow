from django.db import transaction
from django.contrib.auth import get_user_model
from rest_framework import serializers
from django.db.models import Q

from .models import Project, Membership, Task, Workspace

User = get_user_model()


class TaskSerializer(serializers.ModelSerializer):
    project = serializers.PrimaryKeyRelatedField(
        queryset=Project.objects.none()
    )

    assignee = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.none(),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = Task
        fields = [
            "id",
            "project",
            "title",
            "description",
            "status",
            "priority",
            "created_by",
            "assignee",
            "due_date",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "created_by",
            "created_at",
            "updated_at",
        ]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)

        request = self.context.get("request")

        if request and request.user.is_authenticated:
            # Users can select projects only in their workspaces.
            self.fields["project"].queryset = (
                Project.objects.filter(
                    workspace__memberships__user=request.user
                ).distinct()
            )

            # Limit assignees to users sharing a workspace
            # with the current user.
            self.fields["assignee"].queryset = (
                User.objects.filter(
                    workspace_memberships__workspace__memberships__user=(
                        request.user
                    )
                ).distinct()
            )

    def validate(self, attrs):
        attrs = super().validate(attrs)

        # For updates, retain the existing project if none was submitted.
        project = attrs.get(
            "project",
            getattr(self.instance, "project", None),
        )

        # For updates, retain the existing assignee if none was submitted.
        assignee = attrs.get(
            "assignee",
            getattr(self.instance, "assignee", None),
        )

        if project and assignee:
            is_member = Membership.objects.filter(
                workspace_id=project.workspace_id,
                user_id=assignee.pk,
            ).exists()

            if not is_member:
                raise serializers.ValidationError({
                    "assignee": (
                        "The assignee must belong to the workspace "
                        "that owns this project."
                    )
                })

        return attrs
    
    def validate_project(self, value):
        if (
            self.instance
            and value.workspace_id != self.instance.project.workspace_id
        ):
            raise serializers.ValidationError(
                "A task cannot be moved to a project in another workspace."
            )

        return value



class WorkspaceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Workspace
        fields = [
            "id",
            "name",
            "created_by",
            "created_at",
        ]
        read_only_fields = [
            'id', 'created_by', 'created_at',
        ]

    @transaction.atomic
    def create(self, validated_data):
        workspace = super().create(validated_data)

        Membership.objects.create(
            workspace=workspace,
            user=workspace.created_by,
            role=Membership.Role.OWNER,
        )

        return workspace
    

class ProjectSerializer(serializers.ModelSerializer):
    workspace = serializers.PrimaryKeyRelatedField(
        queryset=Workspace.objects.none()
    )

    class Meta:
        model = Project
        fields = [
            "id",
            "workspace",
            "name",
            "description",
            "created_by",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "created_by",
            "created_at",
            "updated_at",
        ]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)

        request = self.context.get("request")

        if request and request.user.is_authenticated:
            self.fields["workspace"].queryset = (
                Workspace.objects.filter(
                    memberships__user=request.user
                ).distinct()
            )
    
    def validate_workspace(self, value):
        if self.instance and value.pk != self.instance.workspace_id:
            raise serializers.ValidationError(
                "A project's workspace cannot be changed after creation."
            )

        return value


class WorkspaceMemberSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    username = serializers.CharField(source="user.username", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)

    class Meta:
        model = Membership
        fields = [
            "id",
            "user_id",
            "username",
            "email",
            "role",
            "joined_at",
        ]

class WorkspaceMemberSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    username = serializers.CharField(source="user.username", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)

    class Meta:
        model = Membership
        fields = [
            "id",
            "user_id",
            "username",
            "email",
            "role",
            "joined_at",
        ]


class WorkspaceMemberCreateSerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=254)
    role = serializers.ChoiceField(
        choices=[
            (Membership.Role.MEMBER, "Member"),
            (Membership.Role.MANAGER, "Manager"),
        ],
        default=Membership.Role.MEMBER,
    )

    def validate(self, attrs):
        identifier = attrs["identifier"].strip()

        user = User.objects.filter(
            Q(username__iexact=identifier) |
            Q(email__iexact=identifier)
        ).first()

        if user is None:
            raise serializers.ValidationError({
                "identifier": "No registered user found with this username or email."
            })

        workspace = self.context["workspace"]

        if Membership.objects.filter(
            workspace=workspace,
            user=user,
        ).exists():
            raise serializers.ValidationError({
                "identifier": "This user is already a member of this workspace."
            })

        attrs["user"] = user
        return attrs

    def create(self, validated_data):
        validated_data.pop("identifier", None)
        return Membership.objects.create(**validated_data)
