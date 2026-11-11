from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from tasks.models import Workspace, Membership, Project, Task


User = get_user_model()


class TaskFlowDatabaseTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        # Create users
        cls.alice = User.objects.create_user(
            username="alice_dev",
            password="test-password-123",
        )
        cls.bob = User.objects.create_user(
            username="bob_marketing",
            password="test-password-123",
        )
        cls.charlie = User.objects.create_user(
            username="charlie_dev",
            password="test-password-123",
        )

        # Create workspaces
        cls.workspace_a = Workspace.objects.create(
            name="TaskFlow Development",
            created_by=cls.alice,
        )
        cls.workspace_b = Workspace.objects.create(
            name="Marketing Team",
            created_by=cls.bob,
        )

        # Create memberships
        cls.membership_alice = Membership.objects.create(
            workspace=cls.workspace_a,
            user=cls.alice,
            role=Membership.Role.OWNER,
        )
        cls.membership_charlie = Membership.objects.create(
            workspace=cls.workspace_a,
            user=cls.charlie,
            role=Membership.Role.MEMBER,
        )
        cls.membership_bob = Membership.objects.create(
            workspace=cls.workspace_b,
            user=cls.bob,
            role=Membership.Role.OWNER,
        )

        # Create projects
        cls.project_a = Project.objects.create(
            workspace=cls.workspace_a,
            name="Backend API",
            created_by=cls.alice,
        )
        cls.project_b = Project.objects.create(
            workspace=cls.workspace_b,
            name="Campaign Launch",
            created_by=cls.bob,
        )

    def test_workspace_returns_its_projects(self):
        projects = self.workspace_a.projects.all()

        self.assertIn(self.project_a, projects)
        self.assertNotIn(self.project_b, projects)

    def test_workspace_returns_its_memberships(self):
        memberships = self.workspace_a.memberships.all()

        self.assertEqual(memberships.count(), 2)
        self.assertIn(self.membership_alice, memberships)
        self.assertIn(self.membership_charlie, memberships)

    def test_duplicate_workspace_membership_is_rejected(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Membership.objects.create(
                    workspace=self.workspace_a,
                    user=self.alice,
                    role=Membership.Role.MEMBER,
                )

    def test_workspace_member_can_be_assigned_to_task(self):
        task = Task(
            project=self.project_a,
            title="Implement login endpoint",
            created_by=self.alice,
            assignee=self.charlie,
            priority=Task.Priority.HIGH,
        )

        task.full_clean()
        task.save()

        saved_task = Task.objects.get(pk=task.pk)

        self.assertEqual(saved_task.assignee, self.charlie)
        self.assertEqual(saved_task.project, self.project_a)

    def test_user_from_another_workspace_cannot_be_assigned(self):
        task = Task(
            project=self.project_a,
            title="Test invalid assignment",
            created_by=self.alice,
            assignee=self.bob,
        )

        with self.assertRaises(ValidationError) as context:
            task.full_clean()

        self.assertIn("assignee", context.exception.message_dict)

    def test_task_defaults_and_optional_assignee(self):
        task = Task(
            project=self.project_a,
            title="Write API documentation",
            created_by=self.alice,
        )

        task.full_clean()
        task.save()

        self.assertEqual(task.status, Task.Status.TODO)
        self.assertEqual(task.priority, Task.Priority.MEDIUM)
        self.assertIsNone(task.assignee)
        self.assertIsNone(task.due_date)


class TaskFlowAPITests(TaskFlowDatabaseTests):
    def setUp(self):
        self.client = APIClient()

    def test_anonymous_user_cannot_list_tasks(self):
        response = self.client.get("/api/tasks/")

        self.assertIn(
            response.status_code,
            [status.HTTP_401_UNAUTHORIZED,
             status.HTTP_403_FORBIDDEN],
        )

    def test_user_sees_only_tasks_in_their_workspace(self):
        own_task = Task.objects.create(
            project=self.project_a,
            title="Alice's task",
            created_by=self.alice,
        )

        other_task = Task.objects.create(
            project=self.project_b,
            title="Bob's task",
            created_by=self.bob,
        )

        self.client.force_authenticate(user=self.alice)

        response = self.client.get("/api/tasks/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)

        returned_ids = {
            item["id"] for item in response.data["results"]
        }

        self.assertIn(own_task.id, returned_ids)
        self.assertNotIn(other_task.id, returned_ids)

    def test_user_cannot_retrieve_another_workspaces_task(self):
        other_task = Task.objects.create(
            project=self.project_b,
            title="Private marketing task",
            created_by=self.bob,
        )

        self.client.force_authenticate(user=self.alice)

        response = self.client.get(
            f"/api/tasks/{other_task.id}/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_404_NOT_FOUND,
        )

    def test_task_creation_uses_authenticated_user(self):
        self.client.force_authenticate(user=self.alice)

        payload = {
            "project": self.project_a.id,
            "title": "Build task creation endpoint",
            "description": "Verify secure task creation.",
            "status": Task.Status.TODO,
            "priority": Task.Priority.HIGH,
            "assignee": self.charlie.id,
            "created_by": self.bob.id,
        }

        response = self.client.post(
            "/api/tasks/",
            payload,
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED,
            response.data,
        )

        task = Task.objects.get(
            title="Build task creation endpoint"
        )

        self.assertEqual(task.created_by, self.alice)
        self.assertNotEqual(task.created_by, self.bob)
        self.assertEqual(task.assignee, self.charlie)

    def test_task_creation_rejects_cross_workspace_assignee(self):
        self.client.force_authenticate(user=self.alice)

        payload = {
            "project": self.project_a.id,
            "title": "Test invalid assignment",
            "assignee": self.bob.id,
        }

        response = self.client.post(
            "/api/tasks/",
            payload,
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST,
            response.data,
        )

        self.assertFalse(
            Task.objects.filter(
                title="Test invalid assignment"
            ).exists()
        )

    def test_task_update_preserves_original_creator(self):
        task = Task.objects.create(
            project=self.project_a,
            title="Original title",
            created_by=self.alice,
            assignee=self.charlie,
        )

        self.client.force_authenticate(user=self.alice)

        response = self.client.patch(
            f"/api/tasks/{task.id}/",
            {"title": "Updated title"},
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data,
        )

        task.refresh_from_db()

        self.assertEqual(task.title, "Updated title")
        self.assertEqual(task.created_by, self.alice)

    def test_workspace_creation_assigns_owner_membership(self):
        self.client.force_authenticate(user=self.alice)

        response = self.client.post(
            "/api/workspaces/",
            {"name": "New Engineering Team"},
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED,
            response.data,
        )

        workspace = Workspace.objects.get(
            name="New Engineering Team"
        )

        self.assertEqual(workspace.created_by, self.alice)

        membership = Membership.objects.get(
            workspace=workspace,
            user=self.alice,
        )

        self.assertEqual(membership.role, Membership.Role.OWNER)

    def test_workspace_creation_ignores_submitted_creator(self):
        self.client.force_authenticate(user=self.alice)

        response = self.client.post(
            "/api/workspaces/",
            {
                "name": "Secure Workspace",
                "created_by": self.bob.id,
            },
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED,
            response.data,
        )

        workspace = Workspace.objects.get(name="Secure Workspace")

        self.assertEqual(workspace.created_by, self.alice)

    def test_user_sees_only_their_workspaces(self):
        self.client.force_authenticate(user=self.alice)

        response = self.client.get("/api/workspaces/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)

        returned_ids = {
            item["id"] for item in response.data["results"]
        }

        self.assertIn(self.workspace_a.id, returned_ids)
        self.assertNotIn(self.workspace_b.id, returned_ids)

    
    def test_project_creation_in_own_workspace(self):
        self.client.force_authenticate(user=self.alice)

        payload = {
            "workspace": self.workspace_a.id,
            "name": "Notification Service",
            "description": "Build the notification API.",
        }

        response = self.client.post(
            "/api/projects/",
            payload,
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED,
            response.data,
        )

        project = Project.objects.get(name="Notification Service")
        self.assertEqual(project.workspace, self.workspace_a)
        self.assertEqual(project.created_by, self.alice)

    def test_project_creation_rejects_foreign_workspace(self):
        self.client.force_authenticate(user=self.alice)

        payload = {
            "workspace": self.workspace_b.id,
            "name": "Unauthorized Project",
            "description": "Should not be created.",
        }

        response = self.client.post(
            "/api/projects/",
            payload,
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
            response.data,
        )

        self.assertFalse(
            Project.objects.filter(name="Unauthorized Project").exists()
        )

    def test_project_creation_uses_authenticated_creator(self):
        self.client.force_authenticate(user=self.alice)

        payload = {
            "workspace": self.workspace_a.id,
            "name": "Secure Project",
            "description": "Test creator protection.",
            "created_by": self.bob.id,
        }

        response = self.client.post(
            "/api/projects/",
            payload,
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED,
            response.data,
        )

        project = Project.objects.get(name="Secure Project")
        self.assertEqual(project.created_by, self.alice)
        self.assertNotEqual(project.created_by, self.bob)

    def test_user_sees_only_projects_in_their_workspaces(self):
        self.client.force_authenticate(user=self.alice)

        response = self.client.get("/api/projects/")

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data,
        )

        returned_ids = {
            item["id"] for item in response.data["results"]
        }

        self.assertIn(self.project_a.id, returned_ids)
        self.assertNotIn(self.project_b.id, returned_ids)

    def test_user_cannot_retrieve_foreign_workspace_project(self):
        self.client.force_authenticate(user=self.alice)

        response = self.client.get(
            f"/api/projects/{self.project_b.id}/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_404_NOT_FOUND,
            response.data,
        )

    
    def test_project_update(self):
        self.client.force_authenticate(user=self.alice)

        response = self.client.patch(
            f"/api/projects/{self.project_a.id}/",
            {"name": "Updated Backend API"},
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data,
        )

        self.project_a.refresh_from_db()
        self.assertEqual(self.project_a.name, "Updated Backend API")
        self.assertEqual(self.project_a.created_by, self.alice)

    def test_project_delete(self):
        self.client.force_authenticate(user=self.alice)

        response = self.client.delete(
            f"/api/projects/{self.project_a.id}/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_204_NO_CONTENT,
        )
        self.assertFalse(
            Project.objects.filter(pk=self.project_a.id).exists()
        )

    def test_user_cannot_update_foreign_workspace_project(self):
        self.client.force_authenticate(user=self.alice)

        response = self.client.patch(
            f"/api/projects/{self.project_b.id}/",
            {"name": "Unauthorized Change"},
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_404_NOT_FOUND,
        )

        self.project_b.refresh_from_db()
        self.assertEqual(self.project_b.name, "Campaign Launch")

    def test_user_cannot_delete_foreign_workspace_project(self):
        self.client.force_authenticate(user=self.alice)

        response = self.client.delete(
            f"/api/projects/{self.project_b.id}/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertTrue(
            Project.objects.filter(pk=self.project_b.id).exists()
        )

    
    def test_owner_can_update_project(self):
        self.client.force_authenticate(user=self.alice)

        response = self.client.patch(
            f"/api/projects/{self.project_a.id}/",
            {"name": "Owner Updated Project"},
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data,
        )

        self.project_a.refresh_from_db()
        self.assertEqual(
            self.project_a.name,
            "Owner Updated Project",
        )

    def test_manager_can_update_project(self):
        Membership.objects.create(
            workspace=self.workspace_a,
            user=self.bob,
            role=Membership.Role.MANAGER,
        )

        self.client.force_authenticate(user=self.bob)

        response = self.client.patch(
            f"/api/projects/{self.project_a.id}/",
            {"name": "Manager Updated Project"},
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data,
        )

        self.project_a.refresh_from_db()
        self.assertEqual(
            self.project_a.name,
            "Manager Updated Project",
        )

    def test_member_cannot_update_project(self):
        self.client.force_authenticate(user=self.charlie)

        response = self.client.patch(
            f"/api/projects/{self.project_a.id}/",
            {"name": "Unauthorized Member Update"},
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
            response.data,
        )

        self.project_a.refresh_from_db()
        self.assertEqual(
            self.project_a.name,
            "Backend API",
        )

    
    def test_owner_can_delete_project(self):
        self.client.force_authenticate(user=self.alice)

        response = self.client.delete(
            f"/api/projects/{self.project_a.id}/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_204_NO_CONTENT,
        )
        self.assertFalse(
            Project.objects.filter(pk=self.project_a.id).exists()
        )

    def test_manager_cannot_delete_project(self):
        Membership.objects.create(
            workspace=self.workspace_a,
            user=self.bob,
            role=Membership.Role.MANAGER,
        )

        self.client.force_authenticate(user=self.bob)

        response = self.client.delete(
            f"/api/projects/{self.project_a.id}/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertTrue(
            Project.objects.filter(pk=self.project_a.id).exists()
        )

    def test_member_cannot_delete_project(self):
        self.client.force_authenticate(user=self.charlie)

        response = self.client.delete(
            f"/api/projects/{self.project_a.id}/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertTrue(
            Project.objects.filter(pk=self.project_a.id).exists()
        )

    
    def test_member_can_create_task(self):
        self.client.force_authenticate(user=self.charlie)

        response = self.client.post(
            "/api/tasks/",
            {
                "project": self.project_a.id,
                "title": "Member-created task",
                "description": "Created by a workspace member.",
            },
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED,
            response.data,
        )

        task = Task.objects.get(title="Member-created task")
        self.assertEqual(task.created_by, self.charlie)

    def test_member_cannot_delete_task(self):
        task = Task.objects.create(
            project=self.project_a,
            title="Protected task",
            created_by=self.alice,
        )

        self.client.force_authenticate(user=self.charlie)

        response = self.client.delete(
            f"/api/tasks/{task.id}/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertTrue(
            Task.objects.filter(pk=task.id).exists()
        )

    def test_manager_can_delete_task(self):
        Membership.objects.create(
            workspace=self.workspace_a,
            user=self.bob,
            role=Membership.Role.MANAGER,
        )

        task = Task.objects.create(
            project=self.project_a,
            title="Manager-deletable task",
            created_by=self.alice,
        )

        self.client.force_authenticate(user=self.bob)

        response = self.client.delete(
            f"/api/tasks/{task.id}/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_204_NO_CONTENT,
        )
        self.assertFalse(
            Task.objects.filter(pk=task.id).exists()
        )

    
    def test_manager_cannot_move_project_to_another_workspace(self):
        # Charlie is a manager in workspace A.
        Membership.objects.filter(
            workspace=self.workspace_a,
            user=self.charlie,
        ).update(role=Membership.Role.MANAGER)

        # Charlie is only a member in workspace B.
        Membership.objects.create(
            workspace=self.workspace_b,
            user=self.charlie,
            role=Membership.Role.MEMBER,
        )

        self.client.force_authenticate(user=self.charlie)

        response = self.client.patch(
            f"/api/projects/{self.project_a.id}/",
            {"workspace": self.workspace_b.id},
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST,
            response.data,
        )

        self.project_a.refresh_from_db()
        self.assertEqual(
            self.project_a.workspace,
            self.workspace_a,
        )

    def test_member_cannot_move_task_to_another_workspace(self):
    # Charlie is a member of workspace A.
    # Give Charlie membership in workspace B as well.
        Membership.objects.create(
            workspace=self.workspace_b,
            user=self.charlie,
            role=Membership.Role.MEMBER,
        )

        task = Task.objects.create(
            project=self.project_a,
            title="Test cross-workspace movement",
            created_by=self.alice,
        )

        self.client.force_authenticate(user=self.charlie)

        response = self.client.patch(
            f"/api/tasks/{task.id}/",
            {"project": self.project_b.id},
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST,
            response.data,
        )

        task.refresh_from_db()
        self.assertEqual(task.project, self.project_a)

    
    def test_task_update_rejects_cross_workspace_assignee(self):
        task = Task.objects.create(
            project=self.project_a,
            title="Test invalid assignee update",
            created_by=self.alice,
        )

        # Alice owns workspace A; Bob belongs to workspace B.
        self.client.force_authenticate(user=self.alice)

        response = self.client.patch(
            f"/api/tasks/{task.id}/",
            {"assignee": self.bob.id},
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST,
            response.data,
        )

        task.refresh_from_db()
        self.assertIsNone(task.assignee)


    def test_member_cannot_create_project(self):
        self.client.force_authenticate(user=self.charlie)

        response = self.client.post(
            "/api/projects/",
            {
                "workspace": self.workspace_a.id,
                "name": "Unauthorized Project",
                "description": "This should not be created.",
            },
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
            response.data,
        )

        self.assertFalse(
            Project.objects.filter(
                workspace=self.workspace_a,
                name="Unauthorized Project",
            ).exists()
        )

    
    def test_anonymous_user_cannot_list_projects(self):
        response = self.client.get("/api/projects/")

        self.assertIn(
            response.status_code,
            [
                status.HTTP_401_UNAUTHORIZED,
                status.HTTP_403_FORBIDDEN,
            ],
        )

    
    def test_anonymous_user_cannot_retrieve_project(self):
        response = self.client.get(
            f"/api/projects/{self.project_a.id}/"
        )

        self.assertIn(
            response.status_code,
            [
                status.HTTP_401_UNAUTHORIZED,
                status.HTTP_403_FORBIDDEN,
            ],
        )


    def test_anonymous_user_cannot_retrieve_task(self):
        task = Task.objects.create(
            project=self.project_a,
            title="Anonymous access test",
            created_by=self.alice,
        )

        response = self.client.get(
            f"/api/tasks/{task.id}/"
        )

        self.assertIn(
            response.status_code,
            [
                status.HTTP_401_UNAUTHORIZED,
                status.HTTP_403_FORBIDDEN,
            ],
        )


    def test_manager_can_create_project(self):
        Membership.objects.create(
            workspace=self.workspace_a,
            user=self.bob,
            role=Membership.Role.MANAGER,
        )

        self.client.force_authenticate(user=self.bob)

        response = self.client.post(
            "/api/projects/",
            {
                "workspace": self.workspace_a.id,
                "name": "Manager Created Project",
                "description": "Created by a workspace manager.",
            },
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED,
            response.data,
        )

        project = Project.objects.get(
            name="Manager Created Project"
        )
        self.assertEqual(project.workspace, self.workspace_a)
        self.assertEqual(project.created_by, self.bob)


    def test_member_can_update_task(self):
        task = Task.objects.create(
            project=self.project_a,
            title="Original member task",
            created_by=self.alice,
        )

        self.client.force_authenticate(user=self.charlie)

        response = self.client.patch(
            f"/api/tasks/{task.id}/",
            {"title": "Updated by member"},
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data,
        )

        task.refresh_from_db()
        self.assertEqual(task.title, "Updated by member")
        self.assertEqual(task.created_by, self.alice)
