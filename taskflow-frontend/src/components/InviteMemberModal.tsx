import { useState } from "react";
import {
  addWorkspaceMember,
  type AssignableWorkspaceRole,
  type WorkspaceMember,
  type WorkspaceRole,
} from "../api/members";
import { Loader2, UserPlus, X } from "lucide-react";

interface InviteMemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMemberAdded: (member: WorkspaceMember) => void;
  workspaceId: number | "";
  workspaceName?: string;
  currentUserRole: WorkspaceRole | null;
}

export function InviteMemberModal({
  isOpen,
  onClose,
  onMemberAdded,
  workspaceId,
  workspaceName,
  currentUserRole,
}: InviteMemberModalProps) {
  const [identifier, setIdentifier] = useState("");
  const [role, setRole] = useState<AssignableWorkspaceRole>("MEMBER");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  if (!isOpen) return null;

  const canAddManager = currentUserRole === "OWNER";

  function resetForm() {
    setIdentifier("");
    setRole("MEMBER");
    setError(null);
    setFieldErrors({});
  }

  function handleClose() {
    resetForm();
    onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const trimmed = identifier.trim();
    if (!trimmed) {
      setFieldErrors({ identifier: "Please enter a username or email address." });
      return;
    }

    if (!workspaceId) {
      setError("No workspace selected.");
      return;
    }

    setSubmitting(true);

    try {
      const newMember = await addWorkspaceMember(workspaceId as number, {
        identifier: trimmed,
        role,
      });
      onMemberAdded(newMember);
      resetForm();
      onClose();
    } catch (err: unknown) {
      const axiosError = err as {
        response?: {
          status?: number;
          data?: Record<string, unknown> | string;
        };
        message?: string;
      };

      if (axiosError.response?.status === 403) {
        setError("You do not have permission to add members to this workspace.");
      } else if (axiosError.response?.data && typeof axiosError.response.data === "object") {
        const data = axiosError.response.data;
        const newFieldErrors: Record<string, string> = {};

        // Extract field-level errors from DRF response
        for (const [key, value] of Object.entries(data)) {
          if (Array.isArray(value)) {
            newFieldErrors[key] = value.join(" ");
          } else if (typeof value === "string") {
            newFieldErrors[key] = value;
          }
        }

        if (Object.keys(newFieldErrors).length > 0) {
          setFieldErrors(newFieldErrors);
        } else {
          setError("Failed to add member. Please try again.");
        }
      } else {
        setError(axiosError.message || "An unexpected error occurred.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-md rounded-xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E9EAF0] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EEEAFB] text-[#5146A5]">
              <UserPlus size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#252A36]">Add Member</h2>
              {workspaceName && (
                <p className="text-xs text-[#98A2B3]">{workspaceName}</p>
              )}
            </div>
          </div>
          <button
            onClick={handleClose}
            className="text-[#98A2B3] transition hover:text-[#252A36]"
          >
            <X size={20} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-5 px-6 py-5">
          {error && (
            <div className="rounded-lg bg-[#FCEBED] px-4 py-3 text-sm text-[#C94F5A]">
              {error}
            </div>
          )}

          {/* Identifier */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#344054]">
              Username or email <span className="text-[#DC626B]">*</span>
            </label>
            <input
              type="text"
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                setFieldErrors((prev) => {
                  const next = { ...prev };
                  delete next.identifier;
                  return next;
                });
              }}
              placeholder="Enter the user's username or email"
              className={`w-full rounded-lg border px-3.5 py-2.5 text-sm outline-none transition ${
                fieldErrors.identifier
                  ? "border-[#DC626B] focus:ring-1 focus:ring-[#DC626B]"
                  : "border-[#D0D5DD] focus:border-[#5146A5] focus:ring-1 focus:ring-[#5146A5]"
              }`}
              disabled={submitting}
              autoFocus
            />
            {fieldErrors.identifier && (
              <p className="mt-1.5 text-xs text-[#DC626B]">{fieldErrors.identifier}</p>
            )}
            <p className="mt-1.5 text-xs text-[#98A2B3]">
              The user must already have a registered account.
            </p>
          </div>

          {/* Role */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#344054]">
              Role
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as AssignableWorkspaceRole)}
              className="w-full rounded-lg border border-[#D0D5DD] px-3.5 py-2.5 text-sm outline-none transition focus:border-[#5146A5] focus:ring-1 focus:ring-[#5146A5]"
              disabled={submitting}
            >
              <option value="MEMBER">Member</option>
              {canAddManager && <option value="MANAGER">Manager</option>}
            </select>
            {fieldErrors.role && (
              <p className="mt-1.5 text-xs text-[#DC626B]">{fieldErrors.role}</p>
            )}
            <p className="mt-1.5 text-xs text-[#98A2B3]">
              {canAddManager
                ? "As an Owner, you can add Members or Managers."
                : "As a Manager, you can add Members only."}
            </p>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 border-t border-[#E9EAF0] pt-4">
            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              className="rounded-lg border border-[#D0D5DD] px-4 py-2.5 text-sm font-semibold text-[#344054] transition hover:bg-[#F8FAFC] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !identifier.trim()}
              className="flex items-center gap-2 rounded-lg bg-[#5146A5] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#42388E] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting && <Loader2 size={16} className="animate-spin" />}
              Add member
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

