import api from "./axios";
import type { PaginatedResponse } from "./types";

export interface Workspace {
  id: number;
  name: string;
  created_by: number;
  created_at: string;
}

export interface CreateWorkspaceInput {
  name: string;
}

export async function getWorkspaces(): Promise<Workspace[]> {
  const response = await api.get<PaginatedResponse<Workspace>>(
    "/workspaces/"
  );

  return response.data.results;
}

export async function getWorkspaceById(
  workspaceId: number
): Promise<Workspace> {
  const response = await api.get<Workspace>(`/workspaces/${workspaceId}/`);
  return response.data;
}

export async function createWorkspace(
  payload: CreateWorkspaceInput
): Promise<Workspace> {
  const response = await api.post<Workspace>("/workspaces/", payload);
  return response.data;
}
