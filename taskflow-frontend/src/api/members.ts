
import api from "./axios";
import type { PaginatedResponse } from "./types";

export type WorkspaceRole = "OWNER" | "MANAGER" | "MEMBER";
export type AssignableWorkspaceRole = "MANAGER" | "MEMBER";

export interface WorkspaceMember {
  id: number;
  user_id: number;
  username: string;
  email: string;
  role: WorkspaceRole;
  joined_at: string;
}

export interface AddWorkspaceMemberInput {
  identifier: string;
  role?: AssignableWorkspaceRole;
}

export async function getWorkspaceMembers(
  workspaceId: number
): Promise<WorkspaceMember[]> {
  const response = await api.get<PaginatedResponse<WorkspaceMember>>(
    `/workspaces/${workspaceId}/members/`
  );

  return response.data.results;
}

export async function addWorkspaceMember(
  workspaceId: number,
  payload: AddWorkspaceMemberInput
): Promise<WorkspaceMember> {
  const response = await api.post<WorkspaceMember>(
    `/workspaces/${workspaceId}/members/`,
    payload
  );

  return response.data;
}

export async function updateWorkspaceMemberRole(
  workspaceId: number,
  memberId: number,
  role: AssignableWorkspaceRole
): Promise<WorkspaceMember> {
  const response = await api.patch<WorkspaceMember>(
    `/workspaces/${workspaceId}/members/${memberId}/`,
    { role }
  );

  return response.data;
}

export async function removeWorkspaceMember(
  workspaceId: number,
  memberId: number
): Promise<{ detail: string }> {
  const response = await api.delete<{ detail: string }>(
    `/workspaces/${workspaceId}/members/${memberId}/`
  );

  return response.data;
}

