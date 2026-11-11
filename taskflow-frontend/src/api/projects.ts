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

export async function getProjects(): Promise<Project[]> {
  const response = await api.get<PaginatedResponse<Project>>(
    "/projects/"
  );

  return response.data.results;
}