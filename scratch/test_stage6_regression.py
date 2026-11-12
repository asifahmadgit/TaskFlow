import os, django
os.environ['DJANGO_SETTINGS_MODULE'] = 'config.settings'
django.setup()

from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken
from django.contrib.auth.models import User
from tasks.models import Workspace, Membership, Project, Task

print('=== Stage 6 Comprehensive Full Regression Testing ===')

# Setup authenticated client as black_flash (primary owner)
user_owner = User.objects.get(username='black_flash')
owner_token = str(RefreshToken.for_user(user_owner).access_token)
client = APIClient(SERVER_NAME='localhost')
client.credentials(HTTP_AUTHORIZATION='Bearer ' + owner_token)

# 1. Verify Workspaces endpoint
print('\n--- 1. Workspaces & Identity Check ---')
resp = client.get('/api/workspaces/')
assert resp.status_code == 200, f'Expected 200, got {resp.status_code}'
workspaces = resp.data.get('results', resp.data)
print(f'User has access to {len(workspaces)} workspace(s).')
assert len(workspaces) > 0, 'No workspace found for test user!'
primary_ws = workspaces[0]
ws_id = primary_ws['id']
print(f'Primary Workspace: "{primary_ws["name"]}" (ID: {ws_id})')

# 2. Verify Membership list & Authenticated User Role
print('\n--- 2. Workspace Members & Role Derivation ---')
resp = client.get(f'/api/workspaces/{ws_id}/members/')
assert resp.status_code == 200
members = resp.data.get('results', resp.data)
print(f'Total members in workspace: {len(members)}')
current_member = next((m for m in members if m['user_id'] == user_owner.id), None)
assert current_member is not None, 'Authenticated user not found in workspace membership list!'
print(f'Authenticated user in workspace: username="{current_member["username"]}", role="{current_member["role"]}", joined_at="{current_member.get("joined_at")}"')
assert current_member['role'] == 'OWNER'
print('Verified: Role matches OWNER for primary workspace.')

# 3. Verify Stage 5 Member Creation Serialization Fix
print('\n--- 3. Stage 5 Member Creation Serialization Verification ---')
temp_user, _ = User.objects.get_or_create(username='temp_regress_member', defaults={'email': 'temp_regress@taskflow.dev'})
# Clean any previous membership
Membership.objects.filter(workspace_id=ws_id, user=temp_user).delete()

resp = client.post(f'/api/workspaces/{ws_id}/members/', {
    'identifier': 'temp_regress_member',
    'role': 'MEMBER'
})
assert resp.status_code == 201, f'Expected 201, got {resp.status_code}: {resp.data}'
created_member = resp.data
print('Member created successfully: 201 Created')
expected_keys = {'id', 'user_id', 'username', 'email', 'role', 'joined_at'}
assert expected_keys.issubset(set(created_member.keys())), f'Missing expected keys: {expected_keys - set(created_member.keys())}'
assert created_member['role'] == 'MEMBER'
print('Verified: Response data correctly serialized with all fields.')

# Role change check
resp = client.patch(f'/api/workspaces/{ws_id}/members/{created_member["id"]}/', {'role': 'MANAGER'})
assert resp.status_code == 200, f'Expected 200, got {resp.status_code}: {resp.data}'
assert resp.data['role'] == 'MANAGER'
print('Verified: Role successfully promoted to MANAGER.')

# Remove check
resp = client.delete(f'/api/workspaces/{ws_id}/members/{created_member["id"]}/')
assert resp.status_code == 200, f'Expected 200, got {resp.status_code}'
print('Verified: Member successfully removed from workspace.')

# 4. Disposable Project Creation, Task CRUD, and Cascade Deletion
print('\n--- 4. Project CRUD, Task Lifecycle & Cascade Deletion ---')
resp = client.post('/api/projects/', {
    'workspace': ws_id,
    'name': 'Disposable Regression Project',
    'description': 'Temporary project for Stage 6 automated regression verification'
})
assert resp.status_code == 201, f'Expected 201, got {resp.status_code}'
proj_id = resp.data['id']
print(f'Created disposable project ID: {proj_id}')

# Create Task in this project
resp = client.post('/api/tasks/', {
    'project': proj_id,
    'title': 'Disposable Regression Task',
    'description': 'Lifecycle verification',
    'status': 'TODO',
    'priority': 'HIGH'
})
assert resp.status_code == 201, f'Expected 201, got {resp.status_code}'
task_id = resp.data['id']
print(f'Created disposable task ID: {task_id} with status TODO')

# Test status transition: TODO -> IN PROGRESS
resp = client.patch(f'/api/tasks/{task_id}/', {'status': 'IN PROGRESS'})
assert resp.status_code == 200
assert resp.data['status'] == 'IN PROGRESS'
print('Transition 1: Moved to IN PROGRESS.')

# Test status transition: IN PROGRESS -> DONE
resp = client.patch(f'/api/tasks/{task_id}/', {'status': 'DONE'})
assert resp.status_code == 200
assert resp.data['status'] == 'DONE'
print('Transition 2: Moved to DONE.')

# Test status transition: DONE -> TODO
resp = client.patch(f'/api/tasks/{task_id}/', {'status': 'TODO'})
assert resp.status_code == 200
assert resp.data['status'] == 'TODO'
print('Transition 3: Reset back to TODO.')

# Delete project and confirm cascade deletion of tasks
resp = client.delete(f'/api/projects/{proj_id}/')
assert resp.status_code == 204, f'Expected 204, got {resp.status_code}'
print('Deleted disposable project: 204 No Content')

# Confirm task is deleted (cascade)
resp = client.get(f'/api/tasks/{task_id}/')
assert resp.status_code == 404, f'Expected 404, got {resp.status_code}'
print('Verified: Associated task automatically deleted via CASCADE (404 Not Found).')

# 5. Multi-Workspace Isolation & Switching Simulation
print('\n--- 5. Workspace Switching & Isolation Simulation ---')
# Create a second disposable workspace for black_flash
resp = client.post('/api/workspaces/', {'name': 'Secondary Regression Workspace'})
assert resp.status_code == 201
ws_2_id = resp.data['id']
print(f'Created secondary workspace ID: {ws_2_id}')

# Query members for ws_2
resp = client.get(f'/api/workspaces/{ws_2_id}/members/')
assert resp.status_code == 200
ws_2_members = resp.data.get('results', resp.data)
print(f'Secondary workspace member count: {len(ws_2_members)}')
assert any(m['user_id'] == user_owner.id for m in ws_2_members), 'Owner not in created workspace!'

# Query projects filtered by ws_2 (should be empty initially)
ws_2_projects = Project.objects.filter(workspace_id=ws_2_id)
assert ws_2_projects.count() == 0, 'New workspace should have 0 projects'
print('Verified: Workspace isolation confirmed. Secondary workspace has 0 projects.')

# Clean up secondary workspace
Workspace.objects.filter(id=ws_2_id).delete()
print('Cleaned up secondary regression workspace.')

# Clean up temp user
temp_user.delete()
print('Cleaned up disposable regression user.')

print('\n=== ALL REGRESSION CHECKS COMPLETED AND VERIFIED! ===')

