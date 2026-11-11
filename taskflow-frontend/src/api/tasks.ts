import api from "./axios";
import type { PaginatedResponse } from "./types";

export interface Task {
  id: number;
  project: number;
  title: string;
  description: string;
  status: string;
  priority: string;
  created_by: number;
  assignee: number | null;
  due_date: string | null;
  created_at: string;
  updated_at: string;
}

export async function getTasks(): Promise<Task[]> {
  const response = await api.get<PaginatedResponse<Task>>(
    "/tasks/"
  );

  return response.data.results;
}