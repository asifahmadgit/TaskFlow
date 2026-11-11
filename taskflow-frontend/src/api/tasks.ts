import api from "./axios";
import type { PaginatedResponse } from "./types";

export type TaskStatus = "TODO" | "IN PROGRESS" | "DONE";
export type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export interface Task {
  id: number;
  project: number;
  title: string;
  description: string;
  status: TaskStatus | string;
  priority: TaskPriority | string;
  created_by: number;
  assignee: number | null;
  due_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateTaskInput {
  project: number;
  title: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  assignee?: number | null;
  due_date?: string | null;
}

export interface UpdateTaskInput {
  project?: number;
  title?: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  assignee?: number | null;
  due_date?: string | null;
}

export async function getTasks(params?: Record<string, unknown>): Promise<Task[]> {
  const response = await api.get<PaginatedResponse<Task>>(
    "/tasks/",
    { params }
  );

  return response.data.results;
}

export async function getTaskById(taskId: number): Promise<Task> {
  const response = await api.get<Task>(`/tasks/${taskId}/`);
  return response.data;
}

export async function createTask(payload: CreateTaskInput): Promise<Task> {
  const response = await api.post<Task>("/tasks/", payload);
  return response.data;
}

export async function updateTask(
  taskId: number,
  payload: UpdateTaskInput
): Promise<Task> {
  const response = await api.patch<Task>(`/tasks/${taskId}/`, payload);
  return response.data;
}

export async function deleteTask(taskId: number): Promise<void> {
  await api.delete(`/tasks/${taskId}/`);
}
