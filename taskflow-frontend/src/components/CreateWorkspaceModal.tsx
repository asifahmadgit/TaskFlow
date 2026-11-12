import { useState, useEffect } from "react";
import { X, Briefcase, Loader2 } from "lucide-react";
import { createWorkspace } from "../api/workspaces";
import type { Workspace } from "../api/workspaces";

interface CreateWorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onWorkspaceCreated: (createdWorkspace: Workspace) => void;
}

export function CreateWorkspaceModal({
  isOpen,
  onClose,
  onWorkspaceCreated,
}: CreateWorkspaceModalProps) {
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName("");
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
      setError("Workspace name is required.");
      return;
    }

    try {
      setLoading(true);

      const createdWorkspace = await createWorkspace({
        name: trimmedName,
      });

      onWorkspaceCreated(createdWorkspace);
      onClose();
    } catch (err: unknown) {
      console.error("Failed to create workspace:", err);
      const axiosError = err as {
        response?: { status?: number; data?: Record<string, unknown> | string };
        message?: string;
      };

      if (
        axiosError.response?.data &&
        typeof axiosError.response.data === "object"
      ) {
        const data = axiosError.response.data;
        if (Array.isArray(data.name)) {
          setError(data.name[0] as string);
        } else if (typeof data.name === "string") {
          setError(data.name);
        } else if (typeof data.detail === "string") {
          setError(data.detail);
        } else {
          setError("Failed to create workspace. Please check your input.");
        }
      } else {
        setError(axiosError.message || "Failed to create workspace.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
      <div
        className="relative w-full max-w-md rounded-2xl border border-[#E9EAF0] bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E9EAF0] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F0EEFA] text-[#5146A5]">
              <Briefcase size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#252A36]">Create Workspace</h2>
              <p className="text-xs text-[#667085]">
                Add a new workspace to collaborate with your team
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-lg p-1 text-[#98A2B3] transition hover:bg-[#F8FAFC] hover:text-[#252A36] disabled:opacity-50 cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Error message */}
        {error && (
          <div className="mt-4 rounded-lg bg-[#FCEBED] p-3 text-xs text-[#C94F5A]">
            {error}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="workspace-name"
              className="block text-xs font-semibold text-[#252A36]"
            >
              Workspace name <span className="text-[#DC626B]">*</span>
            </label>
            <input
              id="workspace-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Design Team, Acme Corp"
              disabled={loading}
              autoFocus
              className="mt-1.5 w-full rounded-xl border border-[#E9EAF0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm outline-none transition focus:border-[#5146A5] focus:bg-white focus:ring-1 focus:ring-[#5146A5] disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>

          {/* Actions */}
          <div className="mt-6 flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="rounded-xl border border-[#E9EAF0] px-4 py-2.5 text-sm font-semibold text-[#667085] transition hover:bg-[#F8FAFC] hover:text-[#252A36] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !name.trim()}
              className="flex items-center gap-2 rounded-xl bg-[#5146A5] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#42388E] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              {loading && <Loader2 size={16} className="animate-spin" />}
              {loading ? "Creating..." : "Create workspace"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

