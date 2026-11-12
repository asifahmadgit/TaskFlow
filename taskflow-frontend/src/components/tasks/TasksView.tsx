import { useState, useMemo } from "react";
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Columns3,
  Eye,
  FolderKanban,
  LayoutList,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  User as UserIcon,
  X,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
} from "lucide-react";

import type { Task, TaskPriority, TaskStatus } from "../../api/tasks";
import type { Project } from "../../api/projects";
import type { WorkspaceMember, WorkspaceRole } from "../../api/members";
import { updateTask, deleteTask } from "../../api/tasks";

interface TasksViewProps {
  tasks: Task[];
  projects: Project[];
  members: WorkspaceMember[];
  currentUserId: number | null;
  userRole?: WorkspaceRole | null;
  workspaceName?: string;
  onTaskUpdated: (updatedTask: Task) => void;
  onTaskDeleted: (taskId: number) => void;
  onOpenCreateTask: () => void;
}

type OwnershipScope = "assigned" | "all" | "created";
type ViewMode = "list" | "kanban";

export function TasksView({
  tasks,
  projects,
  members,
  currentUserId,
  userRole,
  workspaceName,
  onTaskUpdated,
  onTaskDeleted,
  onOpenCreateTask,
}: TasksViewProps) {
  // View mode
  const [viewMode, setViewMode] = useState<ViewMode>("list");

  // Filter states
  const [scope, setScope] = useState<OwnershipScope>("assigned");
  const [statusFilter, setStatusFilter] = useState<"ALL" | TaskStatus>("ALL");
  const [priorityFilter, setPriorityFilter] = useState<"ALL" | TaskPriority>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // In-flight action tracking
  const [updatingTaskIds, setUpdatingTaskIds] = useState<Set<number>>(new Set());
  const [deletingTaskId, setDeletingTaskId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Selected task for detail modal
  const [detailTask, setDetailTask] = useState<Task | null>(null);

  // Task to delete confirmation
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);

  // Filter tasks belonging strictly to the active workspace projects
  const visibleProjectIds = useMemo(
    () => new Set(projects.map((p) => p.id)),
    [projects]
  );

  const workspaceTasks = useMemo(
    () => tasks.filter((t) => visibleProjectIds.has(t.project)),
    [tasks, visibleProjectIds]
  );

  // Apply search, ownership scope, status, and priority filters
  const filteredTasks = useMemo(() => {
    return workspaceTasks.filter((task) => {
      // 1. Ownership scope filter
      if (scope === "assigned" && currentUserId !== null) {
        if (task.assignee !== currentUserId) return false;
      } else if (scope === "created" && currentUserId !== null) {
        if (task.created_by !== currentUserId) return false;
      }

      // 2. Status filter
      const s = (task.status || "").toUpperCase();
      if (statusFilter !== "ALL") {
        if (statusFilter === "TODO" && !s.includes("TODO")) return false;
        if (statusFilter === "IN PROGRESS" && !s.includes("PROGRESS")) return false;
        if (
          statusFilter === "DONE" &&
          !(s.includes("DONE") || s.includes("COMPLETE"))
        ) {
          return false;
        }
      }

      // 3. Priority filter
      if (priorityFilter !== "ALL") {
        if (task.priority.toUpperCase() !== priorityFilter) return false;
      }

      // 4. Search query (title, description, project name)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const project = projects.find((p) => p.id === task.project);
        const matchTitle = task.title.toLowerCase().includes(q);
        const matchDesc = (task.description || "").toLowerCase().includes(q);
        const matchProject = project?.name.toLowerCase().includes(q) ?? false;
        if (!matchTitle && !matchDesc && !matchProject) return false;
      }

      return true;
    });
  }, [
    workspaceTasks,
    scope,
    currentUserId,
    statusFilter,
    priorityFilter,
    searchQuery,
    projects,
  ]);

  // Counts for tabs
  const assignedCount = useMemo(
    () =>
      workspaceTasks.filter(
        (t) => currentUserId !== null && t.assignee === currentUserId
      ).length,
    [workspaceTasks, currentUserId]
  );

  const allWorkspaceCount = workspaceTasks.length;

  const todoCount = useMemo(
    () =>
      workspaceTasks.filter((t) => (t.status || "").toUpperCase().includes("TODO"))
        .length,
    [workspaceTasks]
  );

  const inProgressCount = useMemo(
    () =>
      workspaceTasks.filter((t) =>
        (t.status || "").toUpperCase().includes("PROGRESS")
      ).length,
    [workspaceTasks]
  );

  const doneCount = useMemo(
    () =>
      workspaceTasks.filter((t) => {
        const s = (t.status || "").toUpperCase();
        return s.includes("DONE") || s.includes("COMPLETE");
      }).length,
    [workspaceTasks]
  );

  // Status progression helper
  async function handleAdvanceStatus(task: Task, targetStatus?: TaskStatus) {
    if (updatingTaskIds.has(task.id)) return;

    let nextStatus: TaskStatus;
    if (targetStatus) {
      nextStatus = targetStatus;
    } else {
      const current = (task.status || "TODO").toUpperCase();
      if (current.includes("TODO")) {
        nextStatus = "IN PROGRESS";
      } else if (current.includes("PROGRESS")) {
        nextStatus = "DONE";
      } else {
        nextStatus = "TODO";
      }
    }

    setUpdatingTaskIds((prev) => new Set(prev).add(task.id));
    setActionError(null);

    try {
      const updated = await updateTask(task.id, { status: nextStatus });
      onTaskUpdated(updated);
      if (detailTask && detailTask.id === task.id) {
        setDetailTask(updated);
      }
    } catch (err: unknown) {
      console.error("Failed to update task status:", err);
      const axiosError = err as {
        response?: { status?: number; data?: Record<string, unknown> | string };
        message?: string;
      };
      if (axiosError.response?.status === 403) {
        setActionError("You do not have permission to update tasks in this workspace.");
      } else {
        setActionError("Failed to update task status on the server.");
      }
    } finally {
      setUpdatingTaskIds((prev) => {
        const next = new Set(prev);
        next.delete(task.id);
        return next;
      });
    }
  }

  // Delete task action
  async function confirmDeleteTask() {
    if (!taskToDelete) return;

    setDeletingTaskId(taskToDelete.id);
    setActionError(null);

    try {
      await deleteTask(taskToDelete.id);
      onTaskDeleted(taskToDelete.id);
      if (detailTask?.id === taskToDelete.id) {
        setDetailTask(null);
      }
      setTaskToDelete(null);
    } catch (err: unknown) {
      console.error("Failed to delete task:", err);
      const axiosError = err as {
        response?: { status?: number; data?: Record<string, unknown> | string };
        message?: string;
      };
      if (axiosError.response?.status === 403) {
        setActionError(
          "Permission denied: Only workspace owners and managers can delete tasks."
        );
      } else {
        setActionError("Failed to delete task. Please try again.");
      }
    } finally {
      setDeletingTaskId(null);
    }
  }

  // Helpers to resolve project and member info
  function getProject(projectId: number): Project | undefined {
    return projects.find((p) => p.id === projectId);
  }

  function getAssigneeMember(assigneeId: number | null): WorkspaceMember | undefined {
    if (!assigneeId) return undefined;
    return members.find((m) => m.user_id === assigneeId);
  }

  function isOverdue(dueDate: string | null, status: string): boolean {
    if (!dueDate) return false;
    const s = status.toUpperCase();
    if (s.includes("DONE") || s.includes("COMPLETE")) return false;
    const due = new Date(dueDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return due < today;
  }

  return (
    <div className="space-y-6">
      {/* View Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[#252A36]">
              {scope === "assigned" ? "My Tasks" : "Workspace Tasks"}
            </h1>
            {workspaceName && (
              <span className="rounded-md bg-[#F0EEFA] px-2.5 py-0.5 text-xs font-semibold text-[#5146A5]">
                {workspaceName}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-[#667085]">
            {scope === "assigned"
              ? "Tasks assigned to you across this workspace."
              : "All collaborative tasks across projects in this workspace."}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* View Mode Toggle */}
          <div className="flex items-center rounded-lg border border-[#E9EAF0] bg-white p-1 shadow-sm">
            <button
              onClick={() => setViewMode("list")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                viewMode === "list"
                  ? "bg-[#F0EEFA] text-[#5146A5]"
                  : "text-[#667085] hover:text-[#252A36]"
              }`}
              title="List View"
            >
              <LayoutList size={15} />
              List
            </button>
            <button
              onClick={() => setViewMode("kanban")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                viewMode === "kanban"
                  ? "bg-[#F0EEFA] text-[#5146A5]"
                  : "text-[#667085] hover:text-[#252A36]"
              }`}
              title="Kanban Board View"
            >
              <Columns3 size={15} />
              Kanban
            </button>
          </div>

          {/* New Task Button */}
          <button
            onClick={onOpenCreateTask}
            className="flex items-center gap-2 rounded-lg bg-[#5146A5] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#42388E]"
          >
            <Plus size={16} />
            Create Task
          </button>
        </div>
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

      {/* Control Bar: Scope tabs + Search + Filters */}
      <div className="rounded-xl border border-[#E9EAF0] bg-white p-4 space-y-3 shadow-sm">
        {/* Ownership Scope Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E9EAF0] pb-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setScope("assigned")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                scope === "assigned"
                  ? "bg-[#5146A5] text-white shadow-sm"
                  : "bg-[#F8FAFC] text-[#667085] hover:bg-[#F0EEFA] hover:text-[#5146A5]"
              }`}
            >
              Assigned to Me ({assignedCount})
            </button>

            <button
              onClick={() => setScope("all")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                scope === "all"
                  ? "bg-[#5146A5] text-white shadow-sm"
                  : "bg-[#F8FAFC] text-[#667085] hover:bg-[#F0EEFA] hover:text-[#5146A5]"
              }`}
            >
              All Workspace Tasks ({allWorkspaceCount})
            </button>

            <button
              onClick={() => setScope("created")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                scope === "created"
                  ? "bg-[#5146A5] text-white shadow-sm"
                  : "bg-[#F8FAFC] text-[#667085] hover:bg-[#F0EEFA] hover:text-[#5146A5]"
              }`}
            >
              Created by Me
            </button>
          </div>

          {/* Quick status summary counts */}
          <div className="hidden sm:flex items-center gap-3 text-xs text-[#667085]">
            <span>To Do: <strong className="text-[#252A36]">{todoCount}</strong></span>
            <span>·</span>
            <span>In Progress: <strong className="text-[#2878C8]">{inProgressCount}</strong></span>
            <span>·</span>
            <span>Done: <strong className="text-[#16A36A]">{doneCount}</strong></span>
          </div>
        </div>

        {/* Search & Filter Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#98A2B3]"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks by title, description, or project..."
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

          <div className="flex items-center gap-2.5">
            {/* Status Filter (Active primarily in List view) */}
            {viewMode === "list" && (
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[#667085] hidden md:inline">
                  Status:
                </span>
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as "ALL" | TaskStatus)
                  }
                  className="rounded-lg border border-[#E9EAF0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-[#252A36] outline-none focus:border-[#5146A5] focus:bg-white cursor-pointer"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="TODO">To Do</option>
                  <option value="IN PROGRESS">In Progress</option>
                  <option value="DONE">Done</option>
                </select>
              </div>
            )}

            {/* Priority Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-[#667085] hidden md:inline">
                Priority:
              </span>
              <select
                value={priorityFilter}
                onChange={(e) =>
                  setPriorityFilter(e.target.value as "ALL" | TaskPriority)
                }
                className="rounded-lg border border-[#E9EAF0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-[#252A36] outline-none focus:border-[#5146A5] focus:bg-white cursor-pointer"
              >
                <option value="ALL">All Priorities</option>
                <option value="URGENT">Urgent</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </select>
            </div>

            {/* Clear Filters Button */}
            {(searchQuery || statusFilter !== "ALL" || priorityFilter !== "ALL") && (
              <button
                onClick={() => {
                  setSearchQuery("");
                  setStatusFilter("ALL");
                  setPriorityFilter("ALL");
                }}
                className="rounded-lg border border-[#E9EAF0] px-2.5 py-1.5 text-xs font-semibold text-[#667085] hover:bg-[#F8FAFC] hover:text-[#DC626B] transition"
                title="Clear all filters"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content: List or Kanban */}
      {viewMode === "list" ? (
        <ListView
          tasks={filteredTasks}
          updatingTaskIds={updatingTaskIds}
          getProject={getProject}
          getAssigneeMember={getAssigneeMember}
          isOverdue={isOverdue}
          onAdvanceStatus={handleAdvanceStatus}
          onViewDetails={(task) => setDetailTask(task)}
          onDeleteTask={(task) => setTaskToDelete(task)}
          userRole={userRole}
          onOpenCreateTask={onOpenCreateTask}
        />
      ) : (
        <KanbanView
          tasks={filteredTasks}
          updatingTaskIds={updatingTaskIds}
          getProject={getProject}
          getAssigneeMember={getAssigneeMember}
          isOverdue={isOverdue}
          onAdvanceStatus={handleAdvanceStatus}
          onViewDetails={(task) => setDetailTask(task)}
          onDeleteTask={(task) => setTaskToDelete(task)}
          userRole={userRole}
          onOpenCreateTask={onOpenCreateTask}
        />
      )}

      {/* Task Details Modal */}
      {detailTask && (
        <TaskDetailModal
          task={detailTask}
          project={getProject(detailTask.project)}
          assignee={getAssigneeMember(detailTask.assignee)}
          isUpdating={updatingTaskIds.has(detailTask.id)}
          userRole={userRole}
          onClose={() => setDetailTask(null)}
          onStatusChange={(newStatus) => handleAdvanceStatus(detailTask, newStatus)}
          onDelete={() => {
            const task = detailTask;
            setDetailTask(null);
            setTaskToDelete(task);
          }}
        />
      )}

      {/* Task Delete Confirmation Modal */}
      {taskToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={() => !deletingTaskId && setTaskToDelete(null)}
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
                <h3 className="text-base font-bold text-[#252A36]">Delete Task</h3>
                <p className="mt-1 text-xs text-[#667085] leading-relaxed">
                  Are you sure you want to permanently delete{" "}
                  <strong className="text-[#252A36]">"{taskToDelete.title}"</strong>?
                  This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setTaskToDelete(null)}
                disabled={Boolean(deletingTaskId)}
                className="rounded-lg px-4 py-2 text-xs font-semibold text-[#667085] hover:bg-[#F8FAFC] transition disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteTask}
                disabled={Boolean(deletingTaskId)}
                className="flex items-center gap-1.5 rounded-lg bg-[#DC626B] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#C94F5A] transition disabled:opacity-50"
              >
                {deletingTaskId ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Trash2 size={14} />
                )}
                {deletingTaskId ? "Deleting..." : "Delete Permanently"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------- LIST VIEW COMPONENT ----------------

function ListView({
  tasks,
  updatingTaskIds,
  getProject,
  getAssigneeMember,
  isOverdue,
  onAdvanceStatus,
  onViewDetails,
  onDeleteTask,
  userRole,
  onOpenCreateTask,
}: {
  tasks: Task[];
  updatingTaskIds: Set<number>;
  getProject: (id: number) => Project | undefined;
  getAssigneeMember: (id: number | null) => WorkspaceMember | undefined;
  isOverdue: (due: string | null, status: string) => boolean;
  onAdvanceStatus: (task: Task, targetStatus?: TaskStatus) => void;
  onViewDetails: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
  userRole?: WorkspaceRole | null;
  onOpenCreateTask: () => void;
}) {
  if (tasks.length === 0) {
    return (
      <div className="rounded-xl border border-[#E9EAF0] bg-white p-12 text-center shadow-sm space-y-3">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F0EEFA] text-[#5146A5]">
          <CheckCircle2 size={24} />
        </div>
        <h3 className="text-base font-bold text-[#252A36]">No tasks found</h3>
        <p className="text-xs text-[#667085] max-w-md mx-auto">
          No tasks match your selected filters or this workspace doesn't have tasks yet.
        </p>
        <button
          onClick={onOpenCreateTask}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#5146A5] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#42388E] transition"
        >
          <Plus size={14} />
          Create First Task
        </button>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-[#E9EAF0] bg-white shadow-sm">
      <div className="divide-y divide-[#E9EAF0]">
        {tasks.map((task) => {
          const project = getProject(task.project);
          const assignee = getAssigneeMember(task.assignee);
          const isUpdating = updatingTaskIds.has(task.id);
          const s = (task.status || "").toUpperCase();
          const isDone = s.includes("DONE") || s.includes("COMPLETE");
          const isInProgress = s.includes("PROGRESS");
          const overdue = isOverdue(task.due_date, task.status);

          return (
            <div
              key={task.id}
              className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 p-4.5 transition hover:bg-[#FAFAFC]"
            >
              {/* Left: Quick Status Button + Title + Project */}
              <div className="flex items-start gap-3.5 flex-1 min-w-0">
                <button
                  type="button"
                  onClick={() => onAdvanceStatus(task)}
                  disabled={isUpdating}
                  title={`Status: ${task.status}. Click to cycle.`}
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-all ${
                    isDone
                      ? "border-[#16A36A] bg-[#16A36A] text-white hover:bg-[#138a59]"
                      : isInProgress
                        ? "border-[#2878C8] bg-[#E9F1FB] text-[#2878C8] hover:border-[#1e5fa0]"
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
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onViewDetails(task)}
                      className={`text-left text-sm font-semibold hover:text-[#5146A5] transition-colors truncate ${
                        isDone ? "text-[#98A2B3] line-through" : "text-[#252A36]"
                      }`}
                    >
                      {task.title}
                    </button>
                  </div>

                  {task.description && (
                    <p className="mt-0.5 text-xs text-[#667085] line-clamp-1">
                      {task.description}
                    </p>
                  )}

                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#98A2B3]">
                    <span className="flex items-center gap-1">
                      <FolderKanban size={12} />
                      {project?.name ?? "Unknown Project"}
                    </span>
                    <span>·</span>
                    <span className="flex items-center gap-1">
                      <UserIcon size={12} />
                      {assignee ? assignee.username : "Unassigned"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right: Badges & Action Buttons */}
              <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-end lg:self-center">
                {/* Status Badge with quick dropdown */}
                <select
                  value={
                    isDone ? "DONE" : isInProgress ? "IN PROGRESS" : "TODO"
                  }
                  onChange={(e) =>
                    onAdvanceStatus(task, e.target.value as TaskStatus)
                  }
                  disabled={isUpdating}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold uppercase tracking-wide border-0 outline-none cursor-pointer ${
                    isDone
                      ? "bg-[#E7F5EF] text-[#16835A]"
                      : isInProgress
                        ? "bg-[#E9F1FB] text-[#2878C8]"
                        : "bg-[#F1F3F9] text-[#667085]"
                  }`}
                >
                  <option value="TODO">To Do</option>
                  <option value="IN PROGRESS">In Progress</option>
                  <option value="DONE">Done</option>
                </select>

                {/* Priority Badge */}
                <span
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold uppercase ${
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

                {/* Due Date & Overdue Indicator */}
                <span
                  className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium ${
                    overdue
                      ? "bg-[#FCEBED] text-[#DC626B] font-semibold"
                      : "text-[#667085]"
                  }`}
                  title={overdue ? "This task is overdue!" : undefined}
                >
                  {overdue ? <AlertCircle size={13} /> : <CalendarDays size={13} />}
                  {task.due_date
                    ? new Date(task.due_date).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                      })
                    : "No deadline"}
                </span>

                {/* Action: Details View */}
                <button
                  onClick={() => onViewDetails(task)}
                  className="rounded-lg p-1.5 text-[#98A2B3] hover:bg-[#F0EEFA] hover:text-[#5146A5] transition"
                  title="View Task Details"
                >
                  <Eye size={16} />
                </button>

                {/* Action: Delete Task (Allowed for Owners & Managers) */}
                {userRole !== "MEMBER" && (
                  <button
                    onClick={() => onDeleteTask(task)}
                    className="rounded-lg p-1.5 text-[#98A2B3] hover:bg-[#FCEBED] hover:text-[#DC626B] transition"
                    title="Delete Task"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------- KANBAN VIEW COMPONENT ----------------

function KanbanView({
  tasks,
  updatingTaskIds,
  getProject,
  getAssigneeMember,
  isOverdue,
  onAdvanceStatus,
  onViewDetails,
  onDeleteTask,
  userRole,
  onOpenCreateTask,
}: {
  tasks: Task[];
  updatingTaskIds: Set<number>;
  getProject: (id: number) => Project | undefined;
  getAssigneeMember: (id: number | null) => WorkspaceMember | undefined;
  isOverdue: (due: string | null, status: string) => boolean;
  onAdvanceStatus: (task: Task, targetStatus?: TaskStatus) => void;
  onViewDetails: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
  userRole?: WorkspaceRole | null;
  onOpenCreateTask: () => void;
}) {
  const columns: {
    id: TaskStatus;
    title: string;
    pillBg: string;
    pillText: string;
    borderTop: string;
  }[] = [
    {
      id: "TODO",
      title: "To Do",
      pillBg: "bg-[#F1F3F9]",
      pillText: "text-[#667085]",
      borderTop: "border-t-[#98A2B3]",
    },
    {
      id: "IN PROGRESS",
      title: "In Progress",
      pillBg: "bg-[#E9F1FB]",
      pillText: "text-[#2878C8]",
      borderTop: "border-t-[#2878C8]",
    },
    {
      id: "DONE",
      title: "Done",
      pillBg: "bg-[#E7F5EF]",
      pillText: "text-[#16A36A]",
      borderTop: "border-t-[#16A36A]",
    },
  ];

  function getColumnTasks(colId: TaskStatus) {
    return tasks.filter((t) => {
      const s = (t.status || "").toUpperCase();
      if (colId === "TODO") return s.includes("TODO");
      if (colId === "IN PROGRESS") return s.includes("PROGRESS");
      if (colId === "DONE") return s.includes("DONE") || s.includes("COMPLETE");
      return false;
    });
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-start">
      {columns.map((column) => {
        const colTasks = getColumnTasks(column.id);

        return (
          <div
            key={column.id}
            className={`rounded-xl border border-[#E9EAF0] bg-[#F8FAFC] p-4 shadow-sm border-t-4 ${column.borderTop} flex flex-col min-h-[480px]`}
          >
            {/* Column Header */}
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E9EAF0]">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm text-[#252A36]">
                  {column.title}
                </h3>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-bold ${column.pillBg} ${column.pillText}`}
                >
                  {colTasks.length}
                </span>
              </div>

              <button
                onClick={onOpenCreateTask}
                className="text-[#98A2B3] hover:text-[#5146A5] p-1 rounded transition"
                title={`Add task to ${column.title}`}
              >
                <Plus size={16} />
              </button>
            </div>

            {/* Column Cards */}
            <div className="space-y-3 flex-1 overflow-y-auto">
              {colTasks.map((task) => {
                const project = getProject(task.project);
                const assignee = getAssigneeMember(task.assignee);
                const isUpdating = updatingTaskIds.has(task.id);
                const overdue = isOverdue(task.due_date, task.status);

                return (
                  <div
                    key={task.id}
                    className="group rounded-xl border border-[#E9EAF0] bg-white p-4 shadow-sm hover:shadow-md transition-all space-y-3"
                  >
                    {/* Top: Project tag & Priority */}
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1 font-medium text-[#667085] truncate max-w-[140px]">
                        <FolderKanban size={13} className="text-[#98A2B3]" />
                        {project?.name ?? "Project"}
                      </span>

                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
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
                    </div>

                    {/* Title & Description */}
                    <div>
                      <h4
                        onClick={() => onViewDetails(task)}
                        className="text-sm font-bold text-[#252A36] hover:text-[#5146A5] cursor-pointer transition leading-snug"
                      >
                        {task.title}
                      </h4>
                      {task.description && (
                        <p className="mt-1 text-xs text-[#667085] line-clamp-2 leading-relaxed">
                          {task.description}
                        </p>
                      )}
                    </div>

                    {/* Metadata: Assignee & Due Date */}
                    <div className="flex items-center justify-between text-xs pt-2 border-t border-[#F1F3F9]">
                      <div className="flex items-center gap-1.5 text-[#667085]">
                        <div className="flex h-5 w-5 items-center justify-center rounded-full bg-[#EEEAFB] text-[10px] font-bold text-[#5146A5]">
                          {assignee ? assignee.username.slice(0, 2).toUpperCase() : "?"}
                        </div>
                        <span className="truncate max-w-[90px]">
                          {assignee ? assignee.username : "Unassigned"}
                        </span>
                      </div>

                      <span
                        className={`flex items-center gap-1 text-[11px] ${
                          overdue
                            ? "text-[#DC626B] font-semibold"
                            : "text-[#98A2B3]"
                        }`}
                      >
                        {overdue ? <AlertCircle size={12} /> : <Clock size={12} />}
                        {task.due_date
                          ? new Date(task.due_date).toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                            })
                          : "No due date"}
                      </span>
                    </div>

                    {/* Kanban Transition Actions */}
                    <div className="flex items-center justify-between pt-2 border-t border-[#F1F3F9]">
                      <div className="flex items-center gap-1">
                        {column.id === "TODO" && (
                          <button
                            onClick={() => onAdvanceStatus(task, "IN PROGRESS")}
                            disabled={isUpdating}
                            className="flex items-center gap-1 rounded bg-[#E9F1FB] px-2.5 py-1 text-[11px] font-semibold text-[#2878C8] hover:bg-[#D9E9F9] transition"
                            title="Move to In Progress"
                          >
                            {isUpdating ? (
                              <Loader2 size={11} className="animate-spin" />
                            ) : (
                              <ArrowRight size={12} />
                            )}
                            Start
                          </button>
                        )}

                        {column.id === "IN PROGRESS" && (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => onAdvanceStatus(task, "TODO")}
                              disabled={isUpdating}
                              className="flex items-center gap-1 rounded bg-[#F1F3F9] px-2 py-1 text-[11px] font-semibold text-[#667085] hover:bg-[#E4E7F0] transition"
                              title="Move back to To Do"
                            >
                              <ArrowLeft size={11} />
                              To Do
                            </button>
                            <button
                              onClick={() => onAdvanceStatus(task, "DONE")}
                              disabled={isUpdating}
                              className="flex items-center gap-1 rounded bg-[#E7F5EF] px-2 py-1 text-[11px] font-semibold text-[#16A36A] hover:bg-[#D4EFE3] transition"
                              title="Mark as Done"
                            >
                              <Check size={11} />
                              Done
                            </button>
                          </div>
                        )}

                        {column.id === "DONE" && (
                          <button
                            onClick={() => onAdvanceStatus(task, "IN PROGRESS")}
                            disabled={isUpdating}
                            className="flex items-center gap-1 rounded bg-[#F1F3F9] px-2.5 py-1 text-[11px] font-semibold text-[#667085] hover:bg-[#E4E7F0] transition"
                            title="Reopen task"
                          >
                            <RotateCcw size={11} />
                            Reopen
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => onViewDetails(task)}
                          className="rounded p-1 text-[#98A2B3] hover:text-[#5146A5] transition"
                          title="View Details"
                        >
                          <Eye size={14} />
                        </button>
                        {userRole !== "MEMBER" && (
                          <button
                            onClick={() => onDeleteTask(task)}
                            className="rounded p-1 text-[#98A2B3] hover:text-[#DC626B] transition"
                            title="Delete Task"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {colTasks.length === 0 && (
                <div className="rounded-xl border border-dashed border-[#D0D5DD] p-6 text-center text-xs text-[#98A2B3]">
                  No tasks in {column.title}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---------------- TASK DETAIL MODAL ----------------

function TaskDetailModal({
  task,
  project,
  assignee,
  isUpdating,
  userRole,
  onClose,
  onStatusChange,
  onDelete,
}: {
  task: Task;
  project?: Project;
  assignee?: WorkspaceMember;
  isUpdating: boolean;
  userRole?: WorkspaceRole | null;
  onClose: () => void;
  onStatusChange: (status: TaskStatus) => void;
  onDelete: () => void;
}) {
  const s = (task.status || "").toUpperCase();
  const isDone = s.includes("DONE") || s.includes("COMPLETE");
  const isInProgress = s.includes("PROGRESS");

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 overflow-y-auto animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[#E9EAF0] bg-white shadow-2xl overflow-hidden my-8"
        role="dialog"
        aria-modal="true"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[#E9EAF0] px-6 py-4.5 bg-[#FBFBFC]">
          <div className="flex items-center gap-2">
            <span
              className={`rounded px-2 py-0.5 text-xs font-bold uppercase ${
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
            <span className="text-xs text-[#98A2B3]">Task #{task.id}</span>
          </div>

          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#98A2B3] hover:bg-[#F0EEFA] hover:text-[#252A36] transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5">
          {/* Title */}
          <div>
            <h2 className="text-xl font-bold text-[#252A36] leading-tight">
              {task.title}
            </h2>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-[#667085]">
              <FolderKanban size={13} className="text-[#5146A5]" />
              Belongs to project:{" "}
              <strong className="text-[#252A36]">
                {project?.name ?? "Unknown Project"}
              </strong>
            </p>
          </div>

          {/* Status Quick Changer */}
          <div className="rounded-xl border border-[#E9EAF0] bg-[#F8FAFC] p-3.5 space-y-2">
            <label className="text-xs font-semibold text-[#667085] uppercase tracking-wider">
              Status State
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onStatusChange("TODO")}
                disabled={isUpdating}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  !isDone && !isInProgress
                    ? "bg-[#5146A5] text-white shadow-sm"
                    : "bg-white border border-[#E9EAF0] text-[#667085] hover:bg-[#F0EEFA]"
                }`}
              >
                To Do
              </button>
              <button
                type="button"
                onClick={() => onStatusChange("IN PROGRESS")}
                disabled={isUpdating}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  isInProgress
                    ? "bg-[#2878C8] text-white shadow-sm"
                    : "bg-white border border-[#E9EAF0] text-[#667085] hover:bg-[#E9F1FB]"
                }`}
              >
                In Progress
              </button>
              <button
                type="button"
                onClick={() => onStatusChange("DONE")}
                disabled={isUpdating}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  isDone
                    ? "bg-[#16A36A] text-white shadow-sm"
                    : "bg-white border border-[#E9EAF0] text-[#667085] hover:bg-[#E7F5EF]"
                }`}
              >
                Done
              </button>
            </div>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-2 gap-4 text-xs">
            {/* Assignee */}
            <div className="space-y-1">
              <span className="text-[#98A2B3] font-medium flex items-center gap-1">
                <UserIcon size={13} />
                Assignee
              </span>
              <p className="font-semibold text-[#252A36]">
                {assignee ? (
                  <span>
                    {assignee.username}{" "}
                    <span className="text-[11px] text-[#98A2B3] font-normal">
                      ({assignee.email})
                    </span>
                  </span>
                ) : (
                  <span className="text-[#98A2B3]">Unassigned</span>
                )}
              </p>
            </div>

            {/* Due Date */}
            <div className="space-y-1">
              <span className="text-[#98A2B3] font-medium flex items-center gap-1">
                <CalendarDays size={13} />
                Due Date
              </span>
              <p className="font-semibold text-[#252A36]">
                {task.due_date
                  ? new Date(task.due_date).toLocaleDateString("en-IN", {
                      weekday: "short",
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })
                  : "No deadline specified"}
              </p>
            </div>

            {/* Created Timestamp */}
            <div className="space-y-1">
              <span className="text-[#98A2B3] font-medium">Created On</span>
              <p className="text-[#667085]">
                {new Date(task.created_at).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </p>
            </div>

            {/* Last Updated */}
            <div className="space-y-1">
              <span className="text-[#98A2B3] font-medium">Last Updated</span>
              <p className="text-[#667085]">
                {new Date(task.updated_at).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </p>
            </div>
          </div>

          {/* Description */}
          <div className="space-y-1.5 pt-2 border-t border-[#E9EAF0]">
            <span className="text-xs font-semibold text-[#667085] uppercase tracking-wider">
              Description
            </span>
            <div className="rounded-xl border border-[#E9EAF0] bg-[#F8FAFC] p-3.5 text-xs text-[#252A36] leading-relaxed whitespace-pre-wrap min-h-[70px]">
              {task.description || "No description provided for this task."}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between border-t border-[#E9EAF0] px-6 py-4 bg-[#FBFBFC]">
          {userRole !== "MEMBER" ? (
            <button
              type="button"
              onClick={onDelete}
              className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#DC626B] hover:bg-[#FCEBED] transition"
            >
              <Trash2 size={14} />
              Delete Task
            </button>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#5146A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#42388E] transition shadow-sm"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
