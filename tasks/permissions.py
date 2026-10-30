from enum import member
from unittest.mock import patch

from rest_framework.permissions import BasePermission, SAFE_METHODS
from .models import Membership, Workspace, Project

class WorkspaceRolePermission(BasePermission):
    def get_membership(self, user, workspace_id):
        if not user or not user.is_authenticated or not workspace_id:
            return None

        return Membership.objects.filter(
            workspace_id=workspace_id,
            user=user,
        ).first()

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated)

class ProjectRolePermission(WorkspaceRolePermission):
    '''
    Owners and managers can create/update projects.
        Only owners can delete projects.
        All workspace members can view projects.
    '''
    
    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False

        if request.method != "POST":
            return True

        workspace_id = request.data.get("workspace")
        membership = self.get_membership(request.user, workspace_id)

        if membership is None:
            return False

        return membership.role in (
            Membership.Role.OWNER,
            Membership.Role.MANAGER,
        )

    
    def has_object_permission(self, request, view, obj):
        membership = self.get_membership(
            request.user,
            obj.workspace_id,
        )

        if membership is None:
            return False

        if request.method in SAFE_METHODS:
            return True

        if request.method == "DELETE":
            return membership.role == Membership.Role.OWNER

        if request.method in ("PUT", "PATCH"):
            return membership.role in (
                Membership.Role.OWNER,
                Membership.Role.MANAGER,
            )

        return False



class TaskRolePermission(WorkspaceRolePermission):
    """
    All workspace members can view, create, and update tasks.
    Owners and managers can also delete tasks.
    """

    def has_permission(self, request, view):
        return super().has_permission(request, view)

    def has_object_permission(self, request, view, obj):
        membership = self.get_membership(
            request.user,
            obj.project.workspace_id,
        )

        if membership is None:
            return False

        if request.method in SAFE_METHODS:
            return True

        if request.method in ("PUT", "PATCH"):
            return True

        if request.method == "DELETE":
            return membership.role in (
                Membership.Role.OWNER,
                Membership.Role.MANAGER,
            )

        return False
