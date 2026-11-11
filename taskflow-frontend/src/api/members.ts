
import api from "./axios";
import type { PaginatedResponse } from "./types";

export interface WorkspaceMember {
  id: number;
  user_id: number;
  username: string;
  email: string;
  role: "OWNER" | "MANAGER" | "MEMBER";
  joined_at: string;
}

export async function getWorkspaceMembers(
  workspaceId: number
): Promise<WorkspaceMember[]> {
  const response = await api.get<PaginatedResponse<WorkspaceMember>>(
    `/workspaces/${workspaceId}/members/`
  );

  return response.data.results;
}
