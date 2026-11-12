import os, django
os.environ['DJANGO_SETTINGS_MODULE'] = 'config.settings'
django.setup()

from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken
from django.contrib.auth.models import User
from tasks.models import Membership, Workspace

print('=== Testing Workspace Member Creation Endpoint Fix ===')

owner = User.objects.get(username='black_flash')
owner_token = str(RefreshToken.for_user(owner).access_token)
owner_client = APIClient(SERVER_NAME='localhost')
owner_client.credentials(HTTP_AUTHORIZATION='Bearer ' + owner_token)

ws = Workspace.objects.filter(memberships__user=owner, memberships__role='OWNER').first()
ws_id = ws.id
print(f'Using workspace: {ws.name} (ID: {ws_id})')

# Create test users if they don't exist
user_member, _ = User.objects.get_or_create(username='test_user_member', defaults={'email': 'user_member@taskflow.dev'})
user_manager, _ = User.objects.get_or_create(username='test_user_manager', defaults={'email': 'user_manager@taskflow.dev'})

# Ensure they aren't members initially
Membership.objects.filter(workspace=ws, user__in=[user_member, user_manager]).delete()

# Test 1: Add a registered user as MEMBER -> 201 Created
print('\n--- Test 1: Add registered user as MEMBER as OWNER ---')
resp = owner_client.post(f'/api/workspaces/{ws_id}/members/', {
    'identifier': 'test_user_member',
    'role': 'MEMBER'
})
print('Status:', resp.status_code)
assert resp.status_code == 201, f'Expected 201, got {resp.status_code}: {resp.data}'
print('Response data:', resp.data)
expected_fields = {'id', 'user_id', 'username', 'email', 'role', 'joined_at'}
assert expected_fields.issubset(set(resp.data.keys())), f'Missing fields: {expected_fields - set(resp.data.keys())}'
assert resp.data['username'] == 'test_user_member'
assert resp.data['role'] == 'MEMBER'
assert Membership.objects.filter(workspace=ws, user=user_member, role='MEMBER').exists(), 'Membership not in DB!'
print('Test 1 PASSED: 201 Created, fields verified, DB persistence confirmed.')

# Test 2: Add a registered user as MANAGER as OWNER -> 201 Created
print('\n--- Test 2: Add registered user as MANAGER as OWNER ---')
resp = owner_client.post(f'/api/workspaces/{ws_id}/members/', {
    'identifier': 'test_user_manager',
    'role': 'MANAGER'
})
print('Status:', resp.status_code)
assert resp.status_code == 201, f'Expected 201, got {resp.status_code}: {resp.data}'
print('Response data:', resp.data)
assert expected_fields.issubset(set(resp.data.keys()))
assert resp.data['username'] == 'test_user_manager'
assert resp.data['role'] == 'MANAGER'
assert Membership.objects.filter(workspace=ws, user=user_manager, role='MANAGER').exists(), 'Membership not in DB!'
print('Test 2 PASSED: 201 Created, fields verified, DB persistence confirmed.')

# Test 3: Add duplicate member -> 400 Bad Request
print('\n--- Test 3: Add duplicate member ---')
resp = owner_client.post(f'/api/workspaces/{ws_id}/members/', {
    'identifier': 'test_user_member',
    'role': 'MEMBER'
})
print('Status:', resp.status_code)
assert resp.status_code == 400, f'Expected 400, got {resp.status_code}: {resp.data}'
print('Error response:', resp.data)
assert 'identifier' in resp.data
print('Test 3 PASSED: 400 Bad Request on duplicate member.')

# Test 4: Add non-existent user -> 400 Bad Request
print('\n--- Test 4: Add nonexistent user ---')
resp = owner_client.post(f'/api/workspaces/{ws_id}/members/', {
    'identifier': 'user_does_not_exist_987654321',
    'role': 'MEMBER'
})
print('Status:', resp.status_code)
assert resp.status_code == 400, f'Expected 400, got {resp.status_code}: {resp.data}'
print('Error response:', resp.data)
assert 'identifier' in resp.data
print('Test 4 PASSED: 400 Bad Request on nonexistent user.')

# Test 5: Manager attempting to add MANAGER -> 403 Forbidden
print('\n--- Test 5: Manager attempting to add MANAGER ---')
mgr_token = str(RefreshToken.for_user(user_manager).access_token)
mgr_client = APIClient(SERVER_NAME='localhost')
mgr_client.credentials(HTTP_AUTHORIZATION='Bearer ' + mgr_token)

other_user, _ = User.objects.get_or_create(username='test_user_other', defaults={'email': 'other@taskflow.dev'})
Membership.objects.filter(workspace=ws, user=other_user).delete()

resp = mgr_client.post(f'/api/workspaces/{ws_id}/members/', {
    'identifier': 'test_user_other',
    'role': 'MANAGER'
})
print('Status:', resp.status_code)
assert resp.status_code == 403, f'Expected 403, got {resp.status_code}: {resp.data}'
print('Permission rejection response:', resp.data)
print('Test 5 PASSED: 403 Forbidden when Manager tries to add Manager.')

# Test 5b: Manager adding MEMBER -> 201 Created
print('\n--- Test 5b: Manager successfully adding MEMBER ---')
resp = mgr_client.post(f'/api/workspaces/{ws_id}/members/', {
    'identifier': 'test_user_other',
    'role': 'MEMBER'
})
print('Status:', resp.status_code)
assert resp.status_code == 201, f'Expected 201, got {resp.status_code}: {resp.data}'
assert resp.data['role'] == 'MEMBER'
print('Test 5b PASSED: Manager can add Member.')

# Cleanup test memberships
Membership.objects.filter(workspace=ws, user__in=[user_member, user_manager, other_user]).delete()
print('\nCleaned up test memberships.')

print('\n=== ALL TARGETED TESTS PASSED SUCCESSFULLY! ===')

