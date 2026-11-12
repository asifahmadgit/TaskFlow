import { useState, useEffect } from "react";
import { X, Calendar, Flag, FolderKanban, User as UserIcon, Loader2 } from "lucide-react";
import { createTask } from "../api/tasks";
import type { Task, TaskPriority, TaskStatus } from "../api/tasks";
import type { Project } from "../api/projects";
import type { WorkspaceMember } from "../api/members";

interface CreateTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTaskCreated: (createdTask: Task) => void;
  projects: Project[];
  members: WorkspaceMember[];
  workspaceName?: string;
  initialProjectId?: number | "";
}

export function CreateTaskModal({
  isOpen,
  onClose,
  onTaskCreated,
  projects,
  members,
  workspaceName,
  initialProjectId,
}: CreateTaskModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState<number | "">("");
  const [assigneeId, setAssigneeId] = useState<number | "">("");
  const [priority, setPriority] = useState<TaskPriority>("MEDIUM");
  const [status, setStatus] = useState<TaskStatus>("TODO");
  const [dueDate, setDueDate] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize or reset defaults when modal opens or projects change
  useEffect(() => {
    if (isOpen) {
      setTitle("");
      setDescription("");
      setPriority("MEDIUM");
      setStatus("TODO");
      setDueDate("");
      setAssigneeId("");
      setError(null);
      setLoading(false);

      if (initialProjectId && projects.some((p) => p.id === initialProjectId)) {
        setProjectId(initialProjectId);
      } else if (projects.length > 0) {
        setProjectId(projects[0].id);
      } else {
        setProjectId("");
      }
    }
  }, [isOpen, projects, initialProjectId]);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError("Task title is required.");
      return;
    }

    if (!projectId) {
      setError("Please select a project for this task.");
      return;
    }

    try {
      setLoading(true);

      const payload = {
        project: Number(projectId),
        title: trimmedTitle,
        description: description.trim(),
        priority,
        status,
        assignee: assigneeId ? Number(assigneeId) : null,
        due_date: dueDate ? new Date(dueDate).toISOString() : null,
      };

      const createdTask = await createTask(payload);
      onTaskCreated(createdTask);
      onClose();
    } catch (err: unknown) {
      console.error("Failed to create task:", err);

      const axiosError = err as {
        response?: {
          status?: number;
          data?: Record<string, unknown> | string;
        };
        message?: string;
      };

      if (axiosError.response?.status === 403) {
        setError("You do not have permission to add tasks to this workspace.");
      } else if (axiosError.response?.data && typeof axiosError.response.data === "object") {
        const errorData = axiosError.response.data as Record<string, string[] | string>;
        const messages = Object.entries(errorData)
          .map(([key, val]) => `${key}: ${Array.isArray(val) ? val.join(" ") : val}`)
          .join(" | ");
        setError(messages || "Failed to create task. Please verify your inputs.");
      } else {
        setError(axiosError.message || "An unexpected error occurred while creating task.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 overflow-y-auto animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[#E9EAF0] bg-white shadow-2xl overflow-hidden transition-all my-8"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E9EAF0] px-6 py-4.5 bg-[#FBFBFC]">
          <div>
            <h2 id="modal-title" className="text-base font-bold text-[#252A36]">
              Create New Task
            </h2>
            <p className="text-xs text-[#667085] mt-0.5">
              {workspaceName ? `Adding to ${workspaceName}` : "Add a task to your workspace project."}
            </p>
          </div>

          <button
            onClick={onClose}
            disabled={loading}
            className="rounded-lg p-1.5 text-[#98A2B3] transition hover:bg-[#F0EEFA] hover:text-[#252A36] disabled:opacity-50"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="rounded-lg bg-[#FCEBED] border border-[#F6D0D3] p-3 text-xs text-[#C94F5A] leading-relaxed">
              {error}
            </div>
          )}

          {/* Title */}
          <div>
            <label className="block text-xs font-semibold text-[#667085] uppercase tracking-wider mb-1.5">
              Title <span className="text-[#DC626B]">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Design authentication workflow"
              className="w-full rounded-lg border border-[#E9EAF0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#252A36] placeholder:text-[#98A2B3] outline-none transition focus:border-[#5146A5] focus:bg-white focus:ring-2 focus:ring-[#5146A5]/10"
              autoFocus
            />
          </div>

          {/* Project Selector */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[#667085] uppercase tracking-wider mb-1.5">
              <FolderKanban size={14} className="text-[#98A2B3]" />
              Project <span className="text-[#DC626B]">*</span>
            </label>
            {projects.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#DC626B]/40 bg-[#FCEBED]/40 p-3 text-xs text-[#C94F5A]">
                No projects exist in this workspace. You must create a project before adding tasks.
              </div>
            ) : (
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value ? Number(e.target.value) : "")}
                className="w-full rounded-lg border border-[#E9EAF0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#252A36] outline-none transition focus:border-[#5146A5] focus:bg-white cursor-pointer"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Priority & Status Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Priority */}
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#667085] uppercase tracking-wider mb-1.5">
                <Flag size={14} className="text-[#98A2B3]" />
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full rounded-lg border border-[#E9EAF0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#252A36] outline-none transition focus:border-[#5146A5] focus:bg-white cursor-pointer"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>

            {/* Status */}
            <div>
              <label className="block text-xs font-semibold text-[#667085] uppercase tracking-wider mb-1.5">
                Initial Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full rounded-lg border border-[#E9EAF0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#252A36] outline-none transition focus:border-[#5146A5] focus:bg-white cursor-pointer"
              >
                <option value="TODO">To Do</option>
                <option value="IN PROGRESS">In Progress</option>
                <option value="DONE">Done</option>
              </select>
            </div>
          </div>

          {/* Assignee & Due Date Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Assignee */}
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#667085] uppercase tracking-wider mb-1.5">
                <UserIcon size={14} className="text-[#98A2B3]" />
                Assignee
              </label>
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value ? Number(e.target.value) : "")}
                className="w-full rounded-lg border border-[#E9EAF0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#252A36] outline-none transition focus:border-[#5146A5] focus:bg-white cursor-pointer"
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.id} value={m.user_id}>
                    {m.username} ({m.role.toLowerCase()})
                  </option>
                ))}
              </select>
            </div>

            {/* Due Date */}
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#667085] uppercase tracking-wider mb-1.5">
                <Calendar size={14} className="text-[#98A2B3]" />
                Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-[#E9EAF0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#252A36] outline-none transition focus:border-[#5146A5] focus:bg-white cursor-pointer"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-[#667085] uppercase tracking-wider mb-1.5">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add optional notes, specifications or checklist..."
              className="w-full rounded-lg border border-[#E9EAF0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#252A36] placeholder:text-[#98A2B3] outline-none transition focus:border-[#5146A5] focus:bg-white focus:ring-2 focus:ring-[#5146A5]/10 resize-none"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E9EAF0]">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="rounded-lg px-4 py-2 text-sm font-semibold text-[#667085] transition hover:bg-[#F8FAFC] hover:text-[#252A36] disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={loading || projects.length === 0}
              className="flex items-center justify-center gap-2 rounded-lg bg-[#5146A5] px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#42388E] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading && <Loader2 size={16} className="animate-spin" />}
              {loading ? "Creating..." : "Create Task"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

