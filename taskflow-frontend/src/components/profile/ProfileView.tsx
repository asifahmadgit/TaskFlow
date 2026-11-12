import {
  Crown,
  ShieldCheck,
  User,
  Mail,
  Hash,
  Briefcase,
  Calendar,
  Info,
} from "lucide-react";
import type { WorkspaceMember, WorkspaceRole } from "../../api/members";

interface ProfileViewProps {
  currentUserId: number | null;
  currentUserMember: WorkspaceMember | null | undefined;
  workspaceName?: string;
  currentUserRole: WorkspaceRole | null;
}

const ROLE_CONFIG: Record<
  WorkspaceRole,
  { label: string; bg: string; text: string; icon: typeof Crown }
> = {
  OWNER: {
    label: "Workspace Owner",
    bg: "bg-[#FFF4E5]",
    text: "text-[#B7791F]",
    icon: Crown,
  },
  MANAGER: {
    label: "Workspace Manager",
    bg: "bg-[#EEEAFB]",
    text: "text-[#5146A5]",
    icon: ShieldCheck,
  },
  MEMBER: {
    label: "Workspace Member",
    bg: "bg-[#F1F3F9]",
    text: "text-[#667085]",
    icon: User,
  },
};

function getInitials(name?: string | null): string {
  if (!name) return "U";
  return name.slice(0, 2).toUpperCase();
}

function formatDate(iso?: string | null): string {
  if (!iso) return "Not available";
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function ProfileView({
  currentUserId,
  currentUserMember,
  workspaceName,
  currentUserRole,
}: ProfileViewProps) {
  const roleConfig = currentUserRole
    ? ROLE_CONFIG[currentUserRole]
    : {
        label: "Member",
        bg: "bg-[#F1F3F9]",
        text: "text-[#667085]",
        icon: User,
      };

  const RoleIcon = roleConfig.icon;
  const username = currentUserMember?.username || "Authenticated User";
  const email = currentUserMember?.email || "Not specified";
  const joinedDate = currentUserMember?.joined_at;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#252A36]">
          User Profile
        </h1>
        <p className="mt-1 text-sm text-[#667085]">
          Your account and active workspace identity.
        </p>
      </div>

      {/* Main Profile Card */}
      <div className="overflow-hidden rounded-xl border border-[#E9EAF0] bg-white shadow-sm">
        {/* Cover Banner */}
        <div className="h-32 bg-gradient-to-r from-[#5146A5] to-[#7B70D3] p-6" />

        {/* Profile Info Header */}
        <div className="relative px-6 pb-6 pt-0 sm:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            {/* Avatar & Title */}
            <div className="flex items-end gap-4">
              <div className="-mt-12 flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl border-4 border-white bg-[#EEEAFB] text-2xl font-bold text-[#5146A5] shadow-md">
                {getInitials(username)}
              </div>
              <div className="pb-1">
                <h2 className="text-xl font-bold text-[#252A36]">
                  {username}
                </h2>
                <p className="text-sm text-[#667085]">{email}</p>
              </div>
            </div>

            {/* Role Badge */}
            <div className="flex items-center gap-2 pb-1">
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${roleConfig.bg} ${roleConfig.text}`}
              >
                <RoleIcon size={14} />
                {roleConfig.label}
              </span>
            </div>
          </div>
        </div>

        {/* Details Grid */}
        <div className="border-t border-[#E9EAF0] bg-[#FAFAFC] px-6 py-6 sm:px-8">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#98A2B3]">
            Account & Workspace Information
          </h3>

          <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* Username */}
            <div className="flex items-start gap-3.5 rounded-xl border border-[#E9EAF0] bg-white p-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#EEEAFB] text-[#5146A5]">
                <User size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#98A2B3]">Username</p>
                <p className="mt-0.5 truncate text-sm font-semibold text-[#252A36]">
                  {username}
                </p>
              </div>
            </div>

            {/* Email */}
            <div className="flex items-start gap-3.5 rounded-xl border border-[#E9EAF0] bg-white p-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#E9F1FB] text-[#2878C8]">
                <Mail size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#98A2B3]">
                  Email Address
                </p>
                <p className="mt-0.5 truncate text-sm font-semibold text-[#252A36]">
                  {email}
                </p>
              </div>
            </div>

            {/* User ID */}
            <div className="flex items-start gap-3.5 rounded-xl border border-[#E9EAF0] bg-white p-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#F1F3F9] text-[#667085]">
                <Hash size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#98A2B3]">User ID</p>
                <p className="mt-0.5 text-sm font-semibold text-[#252A36]">
                  {currentUserId !== null ? `#${currentUserId}` : "Not available"}
                </p>
              </div>
            </div>

            {/* Active Workspace */}
            <div className="flex items-start gap-3.5 rounded-xl border border-[#E9EAF0] bg-white p-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#E7F5EF] text-[#16A36A]">
                <Briefcase size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#98A2B3]">
                  Active Workspace
                </p>
                <p className="mt-0.5 truncate text-sm font-semibold text-[#252A36]">
                  {workspaceName || "None selected"}
                </p>
              </div>
            </div>

            {/* Current Workspace Role */}
            <div className="flex items-start gap-3.5 rounded-xl border border-[#E9EAF0] bg-white p-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#FFF4E5] text-[#B7791F]">
                <RoleIcon size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#98A2B3]">
                  Workspace Role
                </p>
                <p className="mt-0.5 text-sm font-semibold text-[#252A36]">
                  {roleConfig.label}
                </p>
              </div>
            </div>

            {/* Joined Date */}
            <div className="flex items-start gap-3.5 rounded-xl border border-[#E9EAF0] bg-white p-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#EEEAFB] text-[#5146A5]">
                <Calendar size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#98A2B3]">
                  Workspace Member Since
                </p>
                <p className="mt-0.5 text-sm font-semibold text-[#252A36]">
                  {formatDate(joinedDate)}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Read-only Advisory Notice */}
        <div className="flex items-start gap-3 border-t border-[#E9EAF0] bg-white px-6 py-4 sm:px-8">
          <Info size={16} className="mt-0.5 shrink-0 text-[#98A2B3]" />
          <p className="text-xs leading-5 text-[#667085]">
            Profile data is read-only and derived directly from your authenticated
            session and workspace membership. User credentials and workspace
            assignments are managed by the workspace administrator.
          </p>
        </div>
      </div>
    </div>
  );
}

