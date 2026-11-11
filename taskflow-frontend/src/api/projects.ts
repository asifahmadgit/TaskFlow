import api from "./axios";
import type { PaginatedResponse } from "./types";

export interface Project {
  id: number;
  workspace: number;
  name: string;
  description: string;
  created_by: number;
  created_at: string;
  updated_at: string;
}

export interface CreateProjectInput {
  workspace: number;
  name: string;
  description?: string;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string;
}

export async function getProjects(params?: Record<string, unknown>): Promise<Project[]> {
  const response = await api.get<PaginatedResponse<Project>>(
    "/projects/",
    { params }
  );

  return response.data.results;
}

export async function getProjectById(projectId: number): Promise<Project> {
  const response = await api.get<Project>(`/projects/${projectId}/`);
  return response.data;
}

export async function createProject(
  payload: CreateProjectInput
): Promise<Project> {
  const response = await api.post<Project>("/projects/", payload);
  return response.data;
}

export async function updateProject(
  projectId: number,
  payload: UpdateProjectInput
): Promise<Project> {
  const response = await api.patch<Project>(`/projects/${projectId}/`, payload);
  return response.data;
}

export async function deleteProject(projectId: number): Promise<void> {
  await api.delete(`/projects/${projectId}/`);
}
