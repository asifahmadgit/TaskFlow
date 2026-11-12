import { useState } from "react";
import {
  updateWorkspaceMemberRole,
  removeWorkspaceMember,
  type WorkspaceMember,
  type WorkspaceRole,
  type AssignableWorkspaceRole,
} from "../../api/members";
import {
  AlertTriangle,
  ChevronDown,
  Crown,
  Loader2,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  User,
  UserPlus,
  Users,
  X,
} from "lucide-react";

interface MembersViewProps {
  members: WorkspaceMember[];
  currentUserId: number | null;
  currentUserRole: WorkspaceRole | null;
  workspaceId: number | "";
  workspaceName?: string;
  membersLoading: boolean;
  onOpenAddMember: () => void;
  onMembersChanged: () => void;
}

/* ────────────────────── role badge config ────────────────────── */

const ROLE_CONFIG: Record<
  WorkspaceRole,
  { label: string; bg: string; text: string; icon: typeof Crown }
> = {
  OWNER: {
    label: "Owner",
    bg: "bg-[#FFF4E5]",
    text: "text-[#B7791F]",
    icon: Crown,
  },
  MANAGER: {
    label: "Manager",
    bg: "bg-[#EEEAFB]",
    text: "text-[#5146A5]",
    icon: ShieldCheck,
  },
  MEMBER: {
    label: "Member",
    bg: "bg-[#F1F3F9]",
    text: "text-[#667085]",
    icon: User,
  },
};

/* ────────────────────── helpers ────────────────────── */

function getInitials(username: string): string {
  return username.slice(0, 2).toUpperCase();
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/* ────────────────────── component ────────────────────── */

export function MembersView({
  members,
  currentUserId,
  currentUserRole,
  workspaceId,
  workspaceName,
  membersLoading,
  onOpenAddMember,
  onMembersChanged,
}: MembersViewProps) {
  const [search, setSearch] = useState("");

  // Role update state
  const [updatingRoleMemberId, setUpdatingRoleMemberId] = useState<number | null>(null);
  const [roleDropdownId, setRoleDropdownId] = useState<number | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);

  // Delete state
  const [deleteConfirm, setDeleteConfirm] = useState<WorkspaceMember | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const isOwner = currentUserRole === "OWNER";
  const isManager = currentUserRole === "MANAGER";
  const canAddMembers = isOwner || isManager;

  /* ── filter ── */
  const filtered = members.filter((m) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      m.username.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q)
    );
  });

  // Sort: OWNER first, then MANAGER, then MEMBER
  const roleOrder: Record<WorkspaceRole, number> = {
    OWNER: 0,
    MANAGER: 1,
    MEMBER: 2,
  };
  const sorted = [...filtered].sort(
    (a, b) => roleOrder[a.role] - roleOrder[b.role]
  );

  /* ── role change handler ── */
  async function handleRoleChange(
    member: WorkspaceMember,
    newRole: AssignableWorkspaceRole
  ) {
    if (!workspaceId || newRole === member.role) {
      setRoleDropdownId(null);
      return;
    }

    setUpdatingRoleMemberId(member.id);
    setRoleError(null);
    setRoleDropdownId(null);

    try {
      await updateWorkspaceMemberRole(workspaceId as number, member.id, newRole);
      onMembersChanged();
    } catch (err: unknown) {
      const axiosError = err as {
        response?: { status?: number; data?: Record<string, unknown> | string };
        message?: string;
      };
      if (axiosError.response?.status === 403) {
        setRoleError("You do not have permission to change this member's role.");
      } else if (
        axiosError.response?.data &&
        typeof axiosError.response.data === "object"
      ) {
        const data = axiosError.response.data;
        const msg =
          typeof data.detail === "string"
            ? data.detail
            : typeof data.role === "string"
              ? data.role
              : "Failed to update role.";
        setRoleError(msg);
      } else {
        setRoleError("Failed to update role. Please try again.");
      }
    } finally {
      setUpdatingRoleMemberId(null);
    }
  }

  /* ── remove handler ── */
  async function handleRemoveMember() {
    if (!deleteConfirm || !workspaceId) return;

    setDeleting(true);
    setDeleteError(null);

    try {
      await removeWorkspaceMember(workspaceId as number, deleteConfirm.id);
      setDeleteConfirm(null);
      onMembersChanged();
    } catch (err: unknown) {
      const axiosError = err as {
        response?: { status?: number; data?: Record<string, unknown> | string };
        message?: string;
      };
      if (axiosError.response?.status === 403) {
        const detail =
          axiosError.response.data &&
          typeof axiosError.response.data === "object" &&
          typeof (axiosError.response.data as Record<string, unknown>).detail === "string"
            ? (axiosError.response.data as Record<string, string>).detail
            : "You do not have permission to remove this member.";
        setDeleteError(detail);
      } else {
        setDeleteError("Failed to remove member. Please try again.");
      }
    } finally {
      setDeleting(false);
    }
  }

  /* ── can this member be removed by the current user? ── */
  function canRemove(member: WorkspaceMember): boolean {
    // Never allow removing the OWNER
    if (member.role === "OWNER") return false;
    // Don't allow removing yourself via this UI
    if (member.user_id === currentUserId) return false;
    // OWNER can remove anyone (except OWNER, handled above)
    if (isOwner) return true;
    // MANAGER can only remove MEMBER
    if (isManager && member.role === "MEMBER") return true;
    return false;
  }

  /* ── can this member's role be changed? ── */
  function canChangeRole(member: WorkspaceMember): boolean {
    if (!isOwner) return false;
    // Cannot change OWNER's own role
    if (member.role === "OWNER") return false;
    return true;
  }

  /* ────────────────────── render ────────────────────── */

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#252A36]">
            Members
          </h1>
          <p className="mt-1 text-sm text-[#667085]">
            {workspaceName
              ? `Manage members of ${workspaceName}`
              : "Manage workspace members"}
          </p>
        </div>

        {canAddMembers && (
          <button
            onClick={onOpenAddMember}
            className="flex items-center justify-center gap-2 rounded-lg bg-[#5146A5] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#42388E] cursor-pointer"
          >
            <UserPlus size={18} />
            Add member
          </button>
        )}
      </div>

      {/* Search */}
      <div className="flex h-10 w-full max-w-sm items-center gap-2 rounded-lg border border-[#E9EAF0] bg-white px-3">
        <Search size={17} className="shrink-0 text-[#98A2B3]" />
        <input
          type="text"
          placeholder="Search by name or email…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full bg-transparent text-sm outline-none placeholder:text-[#98A2B3]"
        />
        {search && (
          <button
            onClick={() => setSearch("")}
            className="shrink-0 text-[#98A2B3] hover:text-[#252A36]"
          >
            <X size={15} />
          </button>
        )}
      </div>

      {/* Role error banner */}
      {roleError && (
        <div className="flex items-center justify-between rounded-lg bg-[#FCEBED] px-4 py-3 text-sm text-[#C94F5A]">
          <span>{roleError}</span>
          <button
            onClick={() => setRoleError(null)}
            className="font-bold text-[#C94F5A] hover:text-[#9F323D]"
          >
            ✕
          </button>
        </div>
      )}

      {/* Loading state */}
      {membersLoading && (
        <div className="flex items-center justify-center py-16">
          <Loader2 size={28} className="animate-spin text-[#5146A5]" />
          <span className="ml-3 text-sm text-[#667085]">Loading members…</span>
        </div>
      )}

      {/* Empty state */}
      {!membersLoading && sorted.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-xl border border-[#E9EAF0] bg-white py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#F0EEFA] text-[#5146A5]">
            <Users size={26} />
          </div>
          <p className="mt-4 text-sm font-semibold text-[#252A36]">
            {search ? "No members match your search" : "No members found"}
          </p>
          <p className="mt-1 text-xs text-[#667085]">
            {search
              ? "Try a different search term."
              : "This workspace has no members yet."}
          </p>
        </div>
      )}

      {/* Members table */}
      {!membersLoading && sorted.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-[#E9EAF0] bg-white">
          {/* Table header */}
          <div className="hidden border-b border-[#E9EAF0] bg-[#F8FAFC] px-5 py-3 text-xs font-semibold uppercase tracking-wide text-[#98A2B3] md:grid md:grid-cols-12 md:gap-4">
            <div className="col-span-4">Member</div>
            <div className="col-span-3">Email</div>
            <div className="col-span-2">Role</div>
            <div className="col-span-2">Joined</div>
            <div className="col-span-1 text-right">Actions</div>
          </div>

          {/* Member rows */}
          <div className="divide-y divide-[#E9EAF0]">
            {sorted.map((member) => {
              const config = ROLE_CONFIG[member.role];
              const RoleIcon = config.icon;
              const isSelf = member.user_id === currentUserId;
              const isRoleUpdating = updatingRoleMemberId === member.id;
              const showRoleDropdown = roleDropdownId === member.id;

              return (
                <div
                  key={member.id}
                  className="flex flex-col gap-3 p-5 transition hover:bg-[#FAFAFC] md:grid md:grid-cols-12 md:items-center md:gap-4"
                >
                  {/* Avatar + name */}
                  <div className="col-span-4 flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E8EAF2] text-sm font-semibold text-[#5146A5]">
                      {getInitials(member.username)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#252A36]">
                        {member.username}
                        {isSelf && (
                          <span className="ml-1.5 text-xs font-normal text-[#98A2B3]">
                            (you)
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Email */}
                  <div className="col-span-3">
                    <p className="truncate text-sm text-[#667085]">
                      {member.email || "—"}
                    </p>
                  </div>

                  {/* Role */}
                  <div className="col-span-2 relative">
                    {canChangeRole(member) ? (
                      <div className="relative">
                        <button
                          onClick={() =>
                            setRoleDropdownId(showRoleDropdown ? null : member.id)
                          }
                          disabled={isRoleUpdating}
                          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${config.bg} ${config.text} ${
                            isRoleUpdating
                              ? "cursor-wait opacity-60"
                              : "cursor-pointer hover:opacity-80"
                          }`}
                        >
                          {isRoleUpdating ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <RoleIcon size={12} />
                          )}
                          {config.label}
                          <ChevronDown size={12} />
                        </button>

                        {/* Role dropdown */}
                        {showRoleDropdown && (
                          <>
                            <div
                              className="fixed inset-0 z-10"
                              onClick={() => setRoleDropdownId(null)}
                            />
                            <div className="absolute left-0 top-full z-20 mt-1 w-40 rounded-lg border border-[#E9EAF0] bg-white py-1 shadow-lg">
                              <button
                                onClick={() =>
                                  handleRoleChange(member, "MANAGER")
                                }
                                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition hover:bg-[#F8FAFC] ${
                                  member.role === "MANAGER"
                                    ? "font-semibold text-[#5146A5]"
                                    : "text-[#344054]"
                                }`}
                              >
                                <ShieldCheck size={14} />
                                Manager
                                {member.role === "MANAGER" && (
                                  <span className="ml-auto text-xs text-[#98A2B3]">
                                    current
                                  </span>
                                )}
                              </button>
                              <button
                                onClick={() =>
                                  handleRoleChange(member, "MEMBER")
                                }
                                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition hover:bg-[#F8FAFC] ${
                                  member.role === "MEMBER"
                                    ? "font-semibold text-[#5146A5]"
                                    : "text-[#344054]"
                                }`}
                              >
                                <User size={14} />
                                Member
                                {member.role === "MEMBER" && (
                                  <span className="ml-auto text-xs text-[#98A2B3]">
                                    current
                                  </span>
                                )}
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ) : (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ${config.bg} ${config.text}`}
                      >
                        <RoleIcon size={12} />
                        {config.label}
                      </span>
                    )}
                  </div>

                  {/* Joined date */}
                  <div className="col-span-2">
                    <p className="text-xs text-[#667085]">
                      {member.joined_at ? formatDate(member.joined_at) : "—"}
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="col-span-1 flex justify-end">
                    {canRemove(member) && (
                      <button
                        onClick={() => {
                          setDeleteError(null);
                          setDeleteConfirm(member);
                        }}
                        title={`Remove ${member.username}`}
                        className="rounded-lg p-2 text-[#98A2B3] transition hover:bg-[#FCEBED] hover:text-[#DC626B]"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Footer */}
          <div className="border-t border-[#E9EAF0] bg-[#F8FAFC] px-5 py-3">
            <p className="text-xs text-[#98A2B3]">
              {sorted.length} member{sorted.length !== 1 ? "s" : ""}
              {search && ` matching "${search}"`}
              {members.length !== sorted.length &&
                ` of ${members.length} total`}
            </p>
          </div>
        </div>
      )}

      {/* Permission info */}
      {!membersLoading && (
        <div className="flex items-start gap-2.5 rounded-lg border border-[#E9EAF0] bg-[#F8FAFC] px-4 py-3">
          <Shield size={16} className="mt-0.5 shrink-0 text-[#98A2B3]" />
          <div className="text-xs text-[#667085] space-y-1">
            {isOwner && (
              <p>
                As the workspace <strong>Owner</strong>, you can add members,
                change roles, and remove any member.
              </p>
            )}
            {isManager && (
              <p>
                As a <strong>Manager</strong>, you can add and remove Members.
                Only the Owner can change roles or remove Managers.
              </p>
            )}
            {!isOwner && !isManager && (
              <p>
                As a <strong>Member</strong>, you can view the member list.
                Contact an Owner or Manager to make changes.
              </p>
            )}
          </div>
        </div>
      )}

      {/* ──────── Delete confirmation dialog ──────── */}
      {deleteConfirm && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40"
          onClick={() => {
            if (!deleting) {
              setDeleteConfirm(null);
              setDeleteError(null);
            }
          }}
        >
          <div
            className="w-full max-w-sm rounded-xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FCEBED] text-[#DC626B]">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#252A36]">
                  Remove member
                </h3>
                <p className="text-xs text-[#667085]">
                  This action cannot be undone.
                </p>
              </div>
            </div>

            <p className="mt-4 text-sm text-[#344054]">
              Are you sure you want to remove{" "}
              <strong>{deleteConfirm.username}</strong> (
              {deleteConfirm.role.toLowerCase()}) from this workspace?
            </p>
            <p className="mt-2 text-xs text-[#667085]">
              They will lose access to all workspace projects and tasks.
            </p>

            {deleteError && (
              <div className="mt-3 rounded-lg bg-[#FCEBED] px-4 py-3 text-sm text-[#C94F5A]">
                {deleteError}
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                onClick={() => {
                  setDeleteConfirm(null);
                  setDeleteError(null);
                }}
                disabled={deleting}
                className="rounded-lg border border-[#D0D5DD] px-4 py-2.5 text-sm font-semibold text-[#344054] transition hover:bg-[#F8FAFC] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleRemoveMember}
                disabled={deleting}
                className="flex items-center gap-2 rounded-lg bg-[#DC626B] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#C94F5A] disabled:opacity-50"
              >
                {deleting && <Loader2 size={16} className="animate-spin" />}
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
