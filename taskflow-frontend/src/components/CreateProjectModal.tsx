import { useState, useEffect } from "react";
import { X, FolderKanban, Loader2 } from "lucide-react";
import { createProject } from "../api/projects";
import type { Project } from "../api/projects";

interface CreateProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProjectCreated: (createdProject: Project) => void;
  workspaceId: number | "";
  workspaceName?: string;
}

export function CreateProjectModal({
  isOpen,
  onClose,
  onProjectCreated,
  workspaceId,
  workspaceName,
}: CreateProjectModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName("");
      setDescription("");
      setError(null);
      setLoading(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Project name is required.");
      return;
    }

    if (!workspaceId) {
      setError("Please select a valid workspace first.");
      return;
    }

    try {
      setLoading(true);

      const payload = {
        workspace: Number(workspaceId),
        name: trimmedName,
        description: description.trim(),
      };

      const newProject = await createProject(payload);
      onProjectCreated(newProject);
      onClose();
    } catch (err: unknown) {
      console.error("Failed to create project:", err);

      const axiosError = err as {
        response?: {
          status?: number;
          data?: Record<string, string[] | string> | string;
        };
        message?: string;
      };

      if (axiosError.response?.status === 403) {
        setError(
          "Permission denied: Only workspace owners and managers can create projects."
        );
      } else if (
        axiosError.response?.data &&
        typeof axiosError.response.data === "object"
      ) {
        const errorData = axiosError.response.data as Record<
          string,
          string[] | string
        >;
        const messages = Object.entries(errorData)
          .map(([key, val]) => `${key}: ${Array.isArray(val) ? val.join(" ") : val}`)
          .join(" | ");
        setError(messages || "Failed to create project. Please check your inputs.");
      } else {
        setError(
          axiosError.message || "An unexpected error occurred while creating project."
        );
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
        className="w-full max-w-md rounded-2xl border border-[#E9EAF0] bg-white shadow-2xl overflow-hidden my-8"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-project-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E9EAF0] px-6 py-4.5 bg-[#FBFBFC]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F0EEFA] text-[#5146A5]">
              <FolderKanban size={18} />
            </div>
            <div>
              <h2
                id="create-project-title"
                className="text-base font-bold text-[#252A36]"
              >
                Create New Project
              </h2>
              <p className="text-xs text-[#667085]">
                {workspaceName ? `In workspace: ${workspaceName}` : "Add a project to organize tasks"}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            disabled={loading}
            className="rounded-lg p-1.5 text-[#98A2B3] hover:bg-[#F0EEFA] hover:text-[#252A36] transition disabled:opacity-50"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="rounded-lg border border-[#F6D0D3] bg-[#FCEBED] p-3 text-xs text-[#C94F5A] leading-relaxed">
              {error}
            </div>
          )}

          {/* Name */}
          <div>
            <label className="block text-xs font-semibold text-[#667085] uppercase tracking-wider mb-1.5">
              Project Name <span className="text-[#DC626B]">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Website Redesign, Marketing Campaign"
              className="w-full rounded-lg border border-[#E9EAF0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#252A36] placeholder:text-[#98A2B3] outline-none transition focus:border-[#5146A5] focus:bg-white focus:ring-2 focus:ring-[#5146A5]/10"
              autoFocus
            />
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
              placeholder="What are the main goals and scope of this project?"
              className="w-full rounded-lg border border-[#E9EAF0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#252A36] placeholder:text-[#98A2B3] outline-none transition focus:border-[#5146A5] focus:bg-white focus:ring-2 focus:ring-[#5146A5]/10 resize-none"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E9EAF0]">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="rounded-lg px-4 py-2 text-sm font-semibold text-[#667085] hover:bg-[#F8FAFC] transition disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-lg bg-[#5146A5] px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#42388E] transition disabled:opacity-60"
            >
              {loading && <Loader2 size={16} className="animate-spin" />}
              {loading ? "Creating..." : "Create Project"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

