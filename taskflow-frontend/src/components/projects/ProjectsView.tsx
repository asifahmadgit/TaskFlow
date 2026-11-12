import { useState, useMemo, useEffect } from "react";
import {
  CalendarDays,
  Check,
  FolderKanban,
  Loader2,
  Plus,
  Search,
  Trash2,
  User as UserIcon,
  Users,
  X,
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
} from "lucide-react";

import type { Project } from "../../api/projects";
import type { Task, TaskStatus } from "../../api/tasks";
import type { WorkspaceMember, WorkspaceRole } from "../../api/members";
import { deleteProject } from "../../api/projects";
import { updateTask } from "../../api/tasks";

interface ProjectsViewProps {
  projects: Project[];
  tasks: Task[];
  members: WorkspaceMember[];
  userRole?: WorkspaceRole | null;
  workspaceId?: number | "";
  workspaceName?: string;
  onOpenCreateProject: () => void;
  onOpenCreateTask: (projectId?: number) => void;
  onProjectDeleted: (projectId: number) => void;
  onTaskUpdated: (updatedTask: Task) => void;
}

export function ProjectsView({
  projects,
  tasks,
  members,
  userRole,
  workspaceId,
  workspaceName,
  onOpenCreateProject,
  onOpenCreateTask,
  onProjectDeleted,
  onTaskUpdated,
}: ProjectsViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);

  // Reset selected project when workspace changes or project no longer exists
  useEffect(() => {
    setSelectedProjectId(null);
    setSearchQuery("");
  }, [workspaceId]);

  // In-flight actions
  const [deletingProjectId, setDeletingProjectId] = useState<number | null>(null);
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Permissions
  const canCreate = userRole === "OWNER" || userRole === "MANAGER";
  const canDelete = userRole === "OWNER";

  // Filter projects by search query
  const filteredProjects = useMemo(() => {
    if (!searchQuery.trim()) return projects;
    const q = searchQuery.toLowerCase().trim();
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.description || "").toLowerCase().includes(q)
    );
  }, [projects, searchQuery]);

  // Currently viewed project
  const selectedProject = useMemo(() => {
    if (!selectedProjectId) return null;
    return projects.find((p) => p.id === selectedProjectId) ?? null;
  }, [projects, selectedProjectId]);

  // Project deletion confirmation handler
  async function confirmDeleteProject() {
    if (!projectToDelete) return;

    try {
      setDeletingProjectId(projectToDelete.id);
      setActionError(null);

      await deleteProject(projectToDelete.id);
      onProjectDeleted(projectToDelete.id);

      if (selectedProjectId === projectToDelete.id) {
        setSelectedProjectId(null);
      }
      setProjectToDelete(null);
    } catch (err: unknown) {
      console.error("Failed to delete project:", err);
      const axiosError = err as {
        response?: { status?: number; data?: Record<string, unknown> | string };
        message?: string;
      };

      if (axiosError.response?.status === 403) {
        setActionError("Permission denied: Only the workspace owner can delete projects.");
      } else {
        setActionError("Failed to delete project. Please try again.");
      }
    } finally {
      setDeletingProjectId(null);
    }
  }

  // Helper to find member by user_id
  function getMember(userId: number): WorkspaceMember | undefined {
    return members.find((m) => m.user_id === userId);
  }

  // If a project is selected, render Project Details
  if (selectedProject) {
    return (
      <ProjectDetailView
        project={selectedProject}
        tasks={tasks.filter((t) => t.project === selectedProject.id)}
        members={members}
        canDelete={canDelete}
        onBack={() => setSelectedProjectId(null)}
        onOpenCreateTask={() => onOpenCreateTask(selectedProject.id)}
        onDeleteProject={() => setProjectToDelete(selectedProject)}
        onTaskUpdated={onTaskUpdated}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* View Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[#252A36]">
              Projects
            </h1>
            {workspaceName && (
              <span className="rounded-md bg-[#F0EEFA] px-2.5 py-0.5 text-xs font-semibold text-[#5146A5]">
                {workspaceName}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-[#667085]">
            Manage, track progress, and organize your workspace initiatives.
          </p>
        </div>

        {canCreate && (
          <button
            onClick={onOpenCreateProject}
            className="flex items-center gap-2 rounded-lg bg-[#5146A5] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#42388E] self-start sm:self-auto"
          >
            <Plus size={16} />
            Create Project
          </button>
        )}
      </div>

      {/* Error Banner */}
      {actionError && (
        <div className="flex items-center justify-between rounded-lg border border-[#F6D0D3] bg-[#FCEBED] p-3 text-xs text-[#C94F5A]">
          <div className="flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            onClick={() => setActionError(null)}
            className="font-bold text-[#C94F5A] hover:text-[#9F323D]"
          >
            ✕
          </button>
        </div>
      )}

      {/* Search & Stats Bar */}
      <div className="rounded-xl border border-[#E9EAF0] bg-white p-4 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[#98A2B3]"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search projects by name or description..."
            className="w-full rounded-lg border border-[#E9EAF0] bg-[#F8FAFC] pl-9 pr-8 py-2 text-xs text-[#252A36] outline-none transition focus:border-[#5146A5] focus:bg-white"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#98A2B3] hover:text-[#252A36]"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs text-[#667085]">
          <span>
            Total Projects: <strong className="text-[#252A36]">{projects.length}</strong>
          </span>
          {searchQuery && (
            <span>
              · Matching: <strong className="text-[#5146A5]">{filteredProjects.length}</strong>
            </span>
          )}
        </div>
      </div>

      {/* Project Cards Grid */}
      {filteredProjects.length === 0 ? (
        <div className="rounded-xl border border-[#E9EAF0] bg-white p-12 text-center shadow-sm space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F0EEFA] text-[#5146A5]">
            <FolderKanban size={24} />
          </div>
          <h3 className="text-base font-bold text-[#252A36]">
            {searchQuery ? "No matching projects" : "No projects yet"}
          </h3>
          <p className="text-xs text-[#667085] max-w-md mx-auto">
            {searchQuery
              ? `No projects matched "${searchQuery}". Try a different keyword.`
              : "Projects group your tasks, deadlines and team members together."}
          </p>
          {canCreate && !searchQuery && (
            <button
              onClick={onOpenCreateProject}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#5146A5] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#42388E] transition"
            >
              <Plus size={14} />
              Create First Project
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredProjects.map((project) => {
            const projectTasks = tasks.filter((t) => t.project === project.id);
            const totalTasks = projectTasks.length;
            const completedTasks = projectTasks.filter((t) => {
              const s = (t.status || "").toUpperCase();
              return s.includes("DONE") || s.includes("COMPLETE");
            }).length;
            const progress = totalTasks
              ? Math.round((completedTasks / totalTasks) * 100)
              : 0;

            const creator = getMember(project.created_by);

            return (
              <div
                key={project.id}
                className="group flex flex-col justify-between rounded-xl border border-[#E9EAF0] bg-white p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all"
              >
                <div>
                  {/* Card Top: Icon + Title + Actions */}
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0EEFA] text-[#5146A5]">
                        <FolderKanban size={20} />
                      </div>
                      <div>
                        <h3
                          onClick={() => setSelectedProjectId(project.id)}
                          className="font-bold text-sm text-[#252A36] group-hover:text-[#5146A5] cursor-pointer transition"
                        >
                          {project.name}
                        </h3>
                        <p className="text-[11px] text-[#98A2B3]">
                          By {creator ? creator.username : "Member"}
                        </p>
                      </div>
                    </div>

                    {canDelete && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setProjectToDelete(project);
                        }}
                        className="rounded-lg p-1.5 text-[#98A2B3] hover:bg-[#FCEBED] hover:text-[#DC626B] transition opacity-0 group-hover:opacity-100"
                        title="Delete Project (Owner only)"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>

                  {/* Description */}
                  <p className="text-xs text-[#667085] line-clamp-2 leading-relaxed min-h-[36px]">
                    {project.description || "No description provided."}
                  </p>

                  {/* Progress Bar */}
                  <div className="mt-5 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#667085] font-medium">Progress</span>
                      <span className="font-bold text-[#252A36]">{progress}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#EEF0F4]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${progress}%`,
                          backgroundColor: progress === 100 ? "#16A36A" : "#5146A5",
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Card Footer */}
                <div className="mt-5 flex items-center justify-between border-t border-[#F1F3F9] pt-4 text-xs">
                  <span className="text-[#667085]">
                    <strong className="text-[#252A36]">{completedTasks}</strong> /{" "}
                    {totalTasks} tasks finished
                  </span>

                  <button
                    onClick={() => setSelectedProjectId(project.id)}
                    className="flex items-center gap-1 font-semibold text-[#5146A5] hover:text-[#42388E] transition"
                  >
                    View Details
                    <ArrowUpRight size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Project Delete Confirmation Modal */}
      {projectToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={() => !deletingProjectId && setProjectToDelete(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#E9EAF0] bg-white p-6 shadow-2xl"
            role="dialog"
            aria-modal="true"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FCEBED] text-[#DC626B]">
                <Trash2 size={20} />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-[#252A36]">Delete Project</h3>
                <p className="mt-1 text-xs text-[#667085] leading-relaxed">
                  Are you sure you want to delete{" "}
                  <strong className="text-[#252A36]">"{projectToDelete.name}"</strong>?
                </p>
                <div className="mt-3 rounded-lg bg-[#FFF4E5] border border-[#F6E0B5] p-2.5 text-[11px] text-[#B7791F] flex items-center gap-2">
                  <AlertCircle size={14} className="shrink-0" />
                  <span>
                    <strong>Warning:</strong> Deleting this project will also cascade delete all associated tasks in this project.
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setProjectToDelete(null)}
                disabled={Boolean(deletingProjectId)}
                className="rounded-lg px-4 py-2 text-xs font-semibold text-[#667085] hover:bg-[#F8FAFC] transition disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteProject}
                disabled={Boolean(deletingProjectId)}
                className="flex items-center gap-1.5 rounded-lg bg-[#DC626B] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#C94F5A] transition disabled:opacity-50"
              >
                {deletingProjectId ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Trash2 size={14} />
                )}
                {deletingProjectId ? "Deleting..." : "Delete Project & Tasks"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------- PROJECT DETAILS VIEW ----------------

function ProjectDetailView({
  project,
  tasks,
  members,
  canDelete,
  onBack,
  onOpenCreateTask,
  onDeleteProject,
  onTaskUpdated,
}: {
  project: Project;
  tasks: Task[];
  members: WorkspaceMember[];
  canDelete: boolean;
  onBack: () => void;
  onOpenCreateTask: () => void;
  onDeleteProject: () => void;
  onTaskUpdated: (updatedTask: Task) => void;
}) {
  const [taskStatusFilter, setTaskStatusFilter] = useState<"ALL" | TaskStatus>("ALL");
  const [updatingTaskIds, setUpdatingTaskIds] = useState<Set<number>>(new Set());

  // Statistics
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => {
    const s = (t.status || "").toUpperCase();
    return s.includes("DONE") || s.includes("COMPLETE");
  }).length;
  const inProgressTasks = tasks.filter((t) =>
    (t.status || "").toUpperCase().includes("PROGRESS")
  ).length;
  const todoTasks = tasks.filter((t) =>
    (t.status || "").toUpperCase().includes("TODO")
  ).length;

  const progress = totalTasks
    ? Math.round((completedTasks / totalTasks) * 100)
    : 0;

  // Distinct team members assigned to tasks in this project
  const projectAssigneeIds = useMemo(() => {
    return new Set(tasks.map((t) => t.assignee).filter((id): id is number => id !== null));
  }, [tasks]);

  const assignedTeamMembers = useMemo(() => {
    return members.filter((m) => projectAssigneeIds.has(m.user_id));
  }, [members, projectAssigneeIds]);

  // Filtered project tasks
  const filteredTasks = useMemo(() => {
    if (taskStatusFilter === "ALL") return tasks;
    return tasks.filter((t) => {
      const s = (t.status || "").toUpperCase();
      if (taskStatusFilter === "TODO") return s.includes("TODO");
      if (taskStatusFilter === "IN PROGRESS") return s.includes("PROGRESS");
      if (taskStatusFilter === "DONE") return s.includes("DONE") || s.includes("COMPLETE");
      return true;
    });
  }, [tasks, taskStatusFilter]);

  // Fast task advance
  async function handleAdvanceTask(task: Task) {
    if (updatingTaskIds.has(task.id)) return;

    const current = (task.status || "TODO").toUpperCase();
    let nextStatus: TaskStatus = "TODO";
    if (current.includes("TODO")) {
      nextStatus = "IN PROGRESS";
    } else if (current.includes("PROGRESS")) {
      nextStatus = "DONE";
    } else {
      nextStatus = "TODO";
    }

    setUpdatingTaskIds((prev) => new Set(prev).add(task.id));

    try {
      const updated = await updateTask(task.id, { status: nextStatus });
      onTaskUpdated(updated);
    } catch (err) {
      console.error("Failed to advance task in project details:", err);
    } finally {
      setUpdatingTaskIds((prev) => {
        const next = new Set(prev);
        next.delete(task.id);
        return next;
      });
    }
  }

  const creator = members.find((m) => m.user_id === project.created_by);

  return (
    <div className="space-y-6">
      {/* Back button + Actions bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#5146A5] hover:text-[#42388E] transition"
        >
          <ArrowLeft size={16} />
          Back to all projects
        </button>

        <div className="flex items-center gap-2.5">
          {canDelete && (
            <button
              onClick={onDeleteProject}
              className="flex items-center gap-1.5 rounded-lg border border-[#F6D0D3] bg-white px-3 py-1.5 text-xs font-semibold text-[#DC626B] hover:bg-[#FCEBED] transition"
            >
              <Trash2 size={14} />
              Delete Project
            </button>
          )}

          <button
            onClick={onOpenCreateTask}
            className="flex items-center gap-1.5 rounded-lg bg-[#5146A5] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#42388E] transition"
          >
            <Plus size={15} />
            Add Task to Project
          </button>
        </div>
      </div>

      {/* Project Overview Card */}
      <div className="rounded-2xl border border-[#E9EAF0] bg-white p-6 shadow-sm space-y-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F0EEFA] text-[#5146A5]">
                <FolderKanban size={20} />
              </div>
              <h1 className="text-xl font-bold text-[#252A36]">{project.name}</h1>
            </div>
            <p className="text-xs text-[#667085] leading-relaxed max-w-2xl pt-1">
              {project.description || "No description provided for this project."}
            </p>
          </div>

          <div className="text-xs text-[#98A2B3] space-y-1 shrink-0">
            <p>
              Created by: <strong className="text-[#252A36]">{creator?.username ?? "Member"}</strong>
            </p>
            <p>
              Created on:{" "}
              {new Date(project.created_at).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </p>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="space-y-2 pt-2 border-t border-[#F1F3F9]">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#667085]">Overall Project Completion</span>
            <span className="font-bold text-[#5146A5]">{progress}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EEF0F4]">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${progress}%`,
                backgroundColor: progress === 100 ? "#16A36A" : "#5146A5",
              }}
            />
          </div>
        </div>

        {/* Stat Cards Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <div className="rounded-xl border border-[#E9EAF0] bg-[#F8FAFC] p-3 text-center">
            <p className="text-[11px] font-semibold text-[#98A2B3] uppercase">Total</p>
            <p className="text-lg font-bold text-[#252A36] mt-0.5">{totalTasks}</p>
          </div>
          <div className="rounded-xl border border-[#E9EAF0] bg-[#E7F5EF]/40 p-3 text-center">
            <p className="text-[11px] font-semibold text-[#16A36A] uppercase">Completed</p>
            <p className="text-lg font-bold text-[#16A36A] mt-0.5">{completedTasks}</p>
          </div>
          <div className="rounded-xl border border-[#E9EAF0] bg-[#E9F1FB]/40 p-3 text-center">
            <p className="text-[11px] font-semibold text-[#2878C8] uppercase">In Progress</p>
            <p className="text-lg font-bold text-[#2878C8] mt-0.5">{inProgressTasks}</p>
          </div>
          <div className="rounded-xl border border-[#E9EAF0] bg-[#F8FAFC] p-3 text-center">
            <p className="text-[11px] font-semibold text-[#667085] uppercase">To Do</p>
            <p className="text-lg font-bold text-[#667085] mt-0.5">{todoTasks}</p>
          </div>
        </div>

        {/* Assigned Team Members Section */}
        <div className="space-y-2 pt-2 border-t border-[#F1F3F9]">
          <span className="text-xs font-semibold text-[#667085] uppercase tracking-wider flex items-center gap-1.5">
            <Users size={14} className="text-[#98A2B3]" />
            Assigned Team Members ({assignedTeamMembers.length})
          </span>
          {assignedTeamMembers.length === 0 ? (
            <p className="text-xs text-[#98A2B3]">
              No members currently have tasks assigned in this project.
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {assignedTeamMembers.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center gap-1.5 rounded-lg border border-[#E9EAF0] bg-[#F8FAFC] px-2.5 py-1 text-xs text-[#252A36]"
                >
                  <div className="flex h-5 w-5 items-center justify-center rounded-full bg-[#EEEAFB] text-[10px] font-bold text-[#5146A5]">
                    {m.username.slice(0, 2).toUpperCase()}
                  </div>
                  <span className="font-semibold">{m.username}</span>
                  <span className="text-[10px] text-[#98A2B3]">({m.role.toLowerCase()})</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Associated Tasks Section */}
      <div className="rounded-2xl border border-[#E9EAF0] bg-white overflow-hidden shadow-sm">
        {/* Tasks Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#E9EAF0] p-5 gap-3">
          <div>
            <h2 className="text-base font-bold text-[#252A36]">Project Tasks</h2>
            <p className="text-xs text-[#667085]">
              Tasks linked directly to this project.
            </p>
          </div>

          {/* Status Tabs */}
          <div className="flex items-center gap-1 rounded-lg border border-[#E9EAF0] bg-[#F8FAFC] p-1 text-xs">
            {(["ALL", "TODO", "IN PROGRESS", "DONE"] as const).map((filter) => (
              <button
                key={filter}
                onClick={() => setTaskStatusFilter(filter)}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  taskStatusFilter === filter
                    ? "bg-white text-[#5146A5] shadow-sm"
                    : "text-[#667085] hover:text-[#252A36]"
                }`}
              >
                {filter === "ALL"
                  ? `All (${tasks.length})`
                  : filter === "TODO"
                    ? `To Do (${todoTasks})`
                    : filter === "IN PROGRESS"
                      ? `In Progress (${inProgressTasks})`
                      : `Done (${completedTasks})`}
              </button>
            ))}
          </div>
        </div>

        {/* Tasks List */}
        <div className="divide-y divide-[#E9EAF0]">
          {filteredTasks.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-xs text-[#667085]">
                {taskStatusFilter === "ALL"
                  ? "No tasks have been created in this project yet."
                  : `No tasks in status "${taskStatusFilter}".`}
              </p>
              {taskStatusFilter === "ALL" && (
                <button
                  onClick={onOpenCreateTask}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5146A5] hover:text-[#42388E]"
                >
                  <Plus size={14} />
                  Add First Task
                </button>
              )}
            </div>
          ) : (
            filteredTasks.map((task) => {
              const assignee = members.find((m) => m.user_id === task.assignee);
              const isUpdating = updatingTaskIds.has(task.id);
              const s = (task.status || "").toUpperCase();
              const isDone = s.includes("DONE") || s.includes("COMPLETE");
              const isInProgress = s.includes("PROGRESS");

              return (
                <div
                  key={task.id}
                  className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 transition hover:bg-[#FAFAFC]"
                >
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={() => handleAdvanceTask(task)}
                      disabled={isUpdating}
                      title={`Status: ${task.status}. Click to advance.`}
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-all ${
                        isDone
                          ? "border-[#16A36A] bg-[#16A36A] text-white"
                          : isInProgress
                            ? "border-[#2878C8] bg-[#E9F1FB] text-[#2878C8]"
                            : "border-2 border-[#D0D5DD] hover:border-[#5146A5] bg-transparent"
                      } ${isUpdating ? "cursor-wait opacity-60" : "cursor-pointer"}`}
                    >
                      {isUpdating ? (
                        <Loader2 size={11} className="animate-spin text-[#5146A5]" />
                      ) : isDone ? (
                        <Check size={11} className="stroke-[3]" />
                      ) : isInProgress ? (
                        <div className="h-1.5 w-1.5 rounded-full bg-[#2878C8]" />
                      ) : null}
                    </button>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-semibold truncate ${
                          isDone ? "text-[#98A2B3] line-through" : "text-[#252A36]"
                        }`}
                      >
                        {task.title}
                      </p>
                      {task.description && (
                        <p className="mt-0.5 text-xs text-[#667085] line-clamp-1">
                          {task.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-center">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        isDone
                          ? "bg-[#E7F5EF] text-[#16835A]"
                          : isInProgress
                            ? "bg-[#E9F1FB] text-[#2878C8]"
                            : "bg-[#F1F3F9] text-[#667085]"
                      }`}
                    >
                      {task.status}
                    </span>

                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        task.priority.toLowerCase() === "urgent" ||
                        task.priority.toLowerCase() === "high"
                          ? "bg-[#FCEBED] text-[#C94F5A]"
                          : task.priority.toLowerCase() === "medium"
                            ? "bg-[#FFF4E5] text-[#B7791F]"
                            : "bg-[#E7F5EF] text-[#16835A]"
                      }`}
                    >
                      {task.priority}
                    </span>

                    <span className="flex items-center gap-1 text-xs text-[#667085]">
                      <UserIcon size={12} className="text-[#98A2B3]" />
                      {assignee ? assignee.username : "Unassigned"}
                    </span>

                    {task.due_date && (
                      <span className="flex items-center gap-1 text-xs text-[#98A2B3]">
                        <CalendarDays size={12} />
                        {new Date(task.due_date).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                        })}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
