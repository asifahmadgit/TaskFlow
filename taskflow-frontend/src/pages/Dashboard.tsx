
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { getWorkspaceMembers } from "../api/members";
import type { WorkspaceMember } from "../api/members";

import {
  Activity,
  Bell,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Clock3,
  FolderKanban,
  LayoutDashboard,
  ListTodo,
  Loader2,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  Users,
  Workflow,
  X,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";

import { getWorkspaces } from "../api/workspaces";
import type { Workspace } from "../api/workspaces";

import { getProjects } from "../api/projects";
import type { Project } from "../api/projects";

import { getTasks, updateTask } from "../api/tasks";
import type { Task, TaskStatus } from "../api/tasks";
import { CreateTaskModal } from "../components/CreateTaskModal";
import { TasksView } from "../components/tasks/TasksView";
import { ProjectsView } from "../components/projects/ProjectsView";
import { MembersView } from "../components/members/MembersView";
import { CreateProjectModal } from "../components/CreateProjectModal";
import { InviteMemberModal } from "../components/InviteMemberModal";
import { getCurrentUserId } from "../api/auth";

export function Dashboard() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeNav, setActiveNav] = useState("Dashboard");

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);

  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);

  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<number | "">("");

  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);

  // Task, Project & Member Modal States
  const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false);
  const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);
  const [isInviteMemberOpen, setIsInviteMemberOpen] = useState(false);
  const [preselectedProjectId, setPreselectedProjectId] = useState<number | "">("");
  const [updatingTaskIds, setUpdatingTaskIds] = useState<Set<number>>(new Set());
  const [taskActionError, setTaskActionError] = useState<string | null>(null);

  const currentUserId = getCurrentUserId();
  const currentUserMember = members.find((m) => m.user_id === currentUserId);
  const currentUserRole = currentUserMember?.role ?? null;

  const { logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  // Refresh tasks from server to keep stats and lists synchronized
  async function refreshTasks() {
    try {
      const taskData = await getTasks();
      setTasks(taskData);
    } catch (error) {
      console.error("Failed to refresh tasks:", error);
    }
  }

  async function refreshProjects() {
    try {
      const projectData = await getProjects();
      setProjects(projectData);
    } catch (error) {
      console.error("Failed to refresh projects:", error);
    }
  }

  async function refreshMembers() {
    if (!selectedWorkspaceId) return;
    try {
      const data = await getWorkspaceMembers(selectedWorkspaceId as number);
      setMembers(data);
    } catch (error) {
      console.error("Failed to refresh members:", error);
    }
  }

  function handleTaskCreated(newTask: Task) {
    setTasks((prev) => [newTask, ...prev.filter((t) => t.id !== newTask.id)]);
    refreshTasks();
  }

  function handleProjectCreated(newProject: Project) {
    setProjects((prev) => [newProject, ...prev]);
    refreshProjects();
  }

  function handleProjectDeleted(deletedProjectId: number) {
    setProjects((prev) => prev.filter((p) => p.id !== deletedProjectId));
    // Cascade delete associated tasks in local state immediately
    setTasks((prev) => prev.filter((t) => t.project !== deletedProjectId));
    refreshProjects();
    refreshTasks();
  }

  function handleMemberAdded(newMember: WorkspaceMember) {
    setMembers((prev) => [...prev, newMember]);
    refreshMembers();
  }

  function handleTaskUpdated(updatedTask: Task) {
    setTasks((prev) =>
      prev.map((t) => (t.id === updatedTask.id ? updatedTask : t))
    );
    refreshTasks();
  }

  function handleTaskDeleted(deletedTaskId: number) {
    setTasks((prev) => prev.filter((t) => t.id !== deletedTaskId));
    refreshTasks();
  }

  async function handleAdvanceStatus(task: Task) {
    if (updatingTaskIds.has(task.id)) return;

    const currentUpper = (task.status || "TODO").toUpperCase();
    let nextStatus: TaskStatus = "TODO";
    if (currentUpper.includes("TODO")) {
      nextStatus = "IN PROGRESS";
    } else if (currentUpper.includes("PROGRESS")) {
      nextStatus = "DONE";
    } else {
      nextStatus = "TODO";
    }

    setUpdatingTaskIds((prev) => new Set(prev).add(task.id));
    setTaskActionError(null);

    // Optimistically update UI
    const previousTasks = [...tasks];
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t))
    );

    try {
      const updatedTask = await updateTask(task.id, { status: nextStatus });
      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? updatedTask : t))
      );
    } catch (err: unknown) {
      console.error("Failed to update task status:", err);
      // Rollback on failure
      setTasks(previousTasks);

      const axiosError = err as {
        response?: { status?: number; data?: Record<string, unknown> | string };
        message?: string;
      };

      if (axiosError.response?.status === 403) {
        setTaskActionError("You do not have permission to modify this task.");
      } else {
        setTaskActionError("Failed to update task status. Change was reverted.");
      }
    } finally {
      setUpdatingTaskIds((prev) => {
        const next = new Set(prev);
        next.delete(task.id);
        return next;
      });
    }
  }

  // Load workspace, project and task data
  useEffect(() => {
    async function loadDashboard() {
      try {
        setLoading(true);
        setApiError(null);

        const [workspaceData, projectData, taskData] =
          await Promise.all([
            getWorkspaces(),
            getProjects(),
            getTasks(),
          ]);

        setWorkspaces(workspaceData);
        setProjects(projectData);
        setTasks(taskData);

        setSelectedWorkspaceId(workspaceData[0]?.id ?? "");
      } catch (error) {
        console.error("Failed to load dashboard:", error);
        setApiError(
          "Unable to load dashboard data. Please try again."
        );
      } finally {
        setLoading(false);
      }
    }
    
    loadDashboard();
  }, []);
  useEffect(() => {
  if (!selectedWorkspaceId) {
    setMembers([]);
    return;
  }

  let cancelled = false;

  async function loadMembers() {
    try {
      setMembersLoading(true);

      const data = await getWorkspaceMembers(
        selectedWorkspaceId as number
      );

      if (!cancelled) {
        setMembers(data);
      }
    } catch (error) {
      console.error("Failed to load workspace members:", error);

      if (!cancelled) {
        setMembers([]);
      }
    } finally {
      if (!cancelled) {
        setMembersLoading(false);
      }
    }
  }

  loadMembers();

  return () => {
    cancelled = true;
  };
}, [selectedWorkspaceId]);

  

  // Current workspace details
  const currentWorkspace = workspaces.find(
    (workspace) => workspace.id === selectedWorkspaceId
  );

  // Filter projects by selected workspace
  const visibleProjects = projects.filter(
    (project) => project.workspace === selectedWorkspaceId
  );

  // Get IDs of projects belonging to the selected workspace
  const visibleProjectIds = new Set(
    visibleProjects.map((project) => project.id)
  );

  // Filter tasks belonging to those projects
  const visibleTasks = tasks.filter(
    (task) => visibleProjectIds.has(task.project)
  );

  // Task statistics
  const completedTasks = visibleTasks.filter((task) => {
    const status = task.status.toLowerCase();
    return status.includes("complete") || status.includes("done");
  }).length;

  const inProgressTasks = visibleTasks.filter((task) =>
    task.status.toLowerCase().includes("progress")
  ).length;

  const overdueTasks = visibleTasks.filter((task) => {
    if (!task.due_date) return false;

    const dueDate = new Date(task.due_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const status = task.status.toLowerCase();
    const isCompleted =
      status.includes("complete") || status.includes("done");

    return dueDate < today && !isCompleted;
  }).length;

  // Calculate progress for each project
  const projectCards = visibleProjects.map((project) => {
    const projectTasks = visibleTasks.filter(
      (task) => task.project === project.id
    );

    const completed = projectTasks.filter((task) => {
      const status = task.status.toLowerCase();
      return status.includes("complete") || status.includes("done");
    }).length;

    const progress = projectTasks.length
      ? Math.round((completed / projectTasks.length) * 100)
      : 0;

    return {
      ...project,
      progress,
      totalTasks: projectTasks.length,
      completedTasks: completed,
    };
  });

  // Tasks with deadlines
  const tasksWithDeadlines = visibleTasks.filter(
    (task) => task.due_date !== null
  ).length;

  // Navigation
  const navigation = [
    {
      label: "WORKSPACE",
      items: [
        { name: "Dashboard", icon: LayoutDashboard },
        { name: "My Tasks", icon: ListTodo },
        { name: "Projects", icon: FolderKanban },
        { name: "Members", icon: Users },
      ],
    },
    {
      label: "PREFERENCES",
      items: [
        { name: "Settings", icon: Settings },
        { name: "Help & Support", icon: CircleHelp },
      ],
    },
  ];

  // Date
  const today = new Date();

  const formattedDate = today.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const greeting =
    today.getHours() < 12
      ? "Good morning"
      : today.getHours() < 17
        ? "Good afternoon"
        : "Good evening";

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#252A36]">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[250px]
        flex-col border-r border-[#E9EAF0] bg-white
        transition-transform duration-300
        lg:translate-x-0
        ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        {/* Brand */}
        <div
          className="flex h-[76px] items-center justify-between
          border-b border-[#E9EAF0] px-6"
        >
          <div className="flex items-center gap-3">
            <div
              className="flex h-9 w-9 items-center justify-center
              rounded-xl bg-[#5146A5] text-white"
            >
              <Workflow size={21} />
            </div>

            <span className="text-xl font-bold tracking-tight">
              TaskFlow
            </span>
          </div>

          <button
            onClick={() => setSidebarOpen(false)}
            className="text-[#667085] lg:hidden"
          >
            <X size={20} />
          </button>
        </div>

        {/* Workspace selector */}
        <div className="px-4 py-5">
          <div
            className="flex w-full items-center justify-between
            rounded-xl border border-[#E9EAF0] p-3
            transition hover:bg-[#F8FAFC]"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center
                rounded-lg bg-[#EEEAFB] font-semibold text-[#5146A5]"
              >
                T
              </div>

              <div className="min-w-0 text-left">
                <p className="text-xs text-[#98A2B3]">
                  Current workspace
                </p>

                <select
                  value={selectedWorkspaceId}
                  onChange={(e) =>
                    setSelectedWorkspaceId(
                      e.target.value ? Number(e.target.value) : ""
                    )
                  }
                  disabled={workspaces.length === 0}
                  className="mt-1 w-full max-w-[145px] truncate
                  bg-transparent text-sm font-semibold outline-none
                  cursor-pointer disabled:cursor-not-allowed"
                >
                  {workspaces.length === 0 ? (
                    <option value="">No workspace</option>
                  ) : (
                    workspaces.map((workspace) => (
                      <option key={workspace.id} value={workspace.id}>
                        {workspace.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <ChevronDown size={16} className="shrink-0 text-[#667085]" />
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-7 px-4 py-2">
          {navigation.map((group) => (
            <div key={group.label}>
              <p
                className="mb-3 px-3 text-[11px] font-semibold
                tracking-[0.12em] text-[#98A2B3]"
              >
                {group.label}
              </p>

              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeNav === item.name;

                  return (
                    <button
                      key={item.name}
                      onClick={() => {
                        setActiveNav(item.name);
                        setSidebarOpen(false);
                      }}
                      className={`flex w-full items-center gap-3
                      rounded-lg px-3 py-2.5 text-sm
                      font-medium transition-all
                      ${
                        active
                          ? "bg-[#F0EEFA] text-[#5146A5]"
                          : "text-[#667085] hover:bg-[#F8FAFC] hover:text-[#252A36]"
                      }`}
                    >
                      <Icon size={19} />
                      {item.name}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* User profile */}
        <div className="border-t border-[#E9EAF0] p-4">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 items-center justify-center
              rounded-full bg-[#E8EAF2] text-sm font-semibold
              text-[#5146A5]"
            >
              AA
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">
                Asif Ahmad
              </p>

              <p className="text-xs text-[#98A2B3]">
                Workspace owner
              </p>
            </div>

            <button
              onClick={handleLogout}
              title="Logout"
              className="text-[#98A2B3] transition hover:text-[#DC626B]"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main application */}
      <div className="min-h-screen lg:ml-[250px]">
        {/* Topbar */}
        <header
          className="sticky top-0 z-30 flex h-[76px]
          items-center justify-between border-b border-[#E9EAF0]
          bg-white/95 px-5 backdrop-blur md:px-8"
        >
          <div className="flex items-center gap-4">
            <button
              onClick={() => setSidebarOpen(true)}
              className="text-[#667085] lg:hidden"
            >
              <Menu size={22} />
            </button>

            <div className="hidden items-center gap-2 text-sm sm:flex">
              <span className="text-[#98A2B3]">Workspace</span>
              <span className="text-[#C0C4CE]">/</span>
              <span className="font-semibold">{activeNav}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 md:gap-5">
            <div
              className="hidden h-10 w-[250px] items-center gap-2
              rounded-lg border border-[#E9EAF0] bg-[#F8FAFC]
              px-3 md:flex"
            >
              <Search size={17} className="text-[#98A2B3]" />

              <input
                placeholder="Search anything..."
                className="w-full bg-transparent text-sm outline-none
                placeholder:text-[#98A2B3]"
              />

              <span
                className="rounded border border-[#E9EAF0]
                bg-white px-1.5 py-0.5 text-[10px] text-[#98A2B3]"
              >
                /
              </span>
            </div>

            <button className="relative text-[#667085] hover:text-[#5146A5]">
              <Bell size={20} />
              <span
                className="absolute -right-1 -top-1 h-2 w-2
                rounded-full bg-[#DC626B]"
              />
            </button>

            <div className="h-8 w-px bg-[#E9EAF0]" />

            <button className="flex items-center gap-2">
              <div
                className="flex h-9 w-9 items-center justify-center
                rounded-full bg-[#E8EAF2] text-xs font-semibold
                text-[#5146A5]"
              >
                AA
              </div>

              <ChevronDown
                size={15}
                className="hidden text-[#667085] sm:block"
              />
            </button>
          </div>
        </header>

        {/* Dashboard content */}
        <main className="mx-auto max-w-[1500px] space-y-8 p-5 md:p-8">
          {loading && (
            <p className="text-sm text-[#667085]">
              Loading your workspace data...
            </p>
          )}

          {apiError && (
            <div
              className="rounded-lg bg-[#FCEBED] p-4
              text-sm text-[#C94F5A]"
            >
              {apiError}
            </div>
          )}

          {/* Main View Router based on activeNav */}
          {activeNav === "My Tasks" ? (
            <TasksView
              tasks={tasks}
              projects={visibleProjects}
              members={members}
              currentUserId={currentUserId}
              userRole={currentUserRole}
              workspaceName={currentWorkspace?.name}
              onTaskUpdated={handleTaskUpdated}
              onTaskDeleted={handleTaskDeleted}
              onOpenCreateTask={() => {
                setPreselectedProjectId("");
                setIsCreateTaskOpen(true);
              }}
            />
          ) : activeNav === "Projects" ? (
            <ProjectsView
              projects={visibleProjects}
              tasks={visibleTasks}
              members={members}
              userRole={currentUserRole}
              workspaceName={currentWorkspace?.name}
              onOpenCreateProject={() => setIsCreateProjectOpen(true)}
              onOpenCreateTask={(projectId) => {
                setPreselectedProjectId(projectId ?? "");
                setIsCreateTaskOpen(true);
              }}
              onProjectDeleted={handleProjectDeleted}
              onTaskUpdated={handleTaskUpdated}
            />
          ) : activeNav === "Members" ? (
            <MembersView
              members={members}
              currentUserId={currentUserId}
              currentUserRole={currentUserRole}
              workspaceId={selectedWorkspaceId}
              workspaceName={currentWorkspace?.name}
              membersLoading={membersLoading}
              onOpenAddMember={() => setIsInviteMemberOpen(true)}
              onMembersChanged={refreshMembers}
            />
          ) : (
            <>
              {/* Welcome section */}
          <section
            className="flex flex-col justify-between gap-4
            sm:flex-row sm:items-center"
          >
            <div>
              <p className="mb-2 text-sm font-medium text-[#667085]">
                {formattedDate}
              </p>

              <h1
                className="text-2xl font-bold tracking-tight
                text-[#252A36] md:text-[28px]"
              >
                {greeting}, Asif
              </h1>

              <p className="mt-2 text-sm text-[#667085]">
                Here's what's happening with your workspace today.
              </p>
            </div>

            <button
              onClick={() => setIsCreateTaskOpen(true)}
              className="flex items-center justify-center gap-2
              rounded-lg bg-[#5146A5] px-5 py-3 text-sm
              font-semibold text-white shadow-sm
              transition hover:bg-[#42388E] cursor-pointer"
            >
              <Plus size={18} />
              Create task
            </button>
          </section>

          {/* Statistics */}
          <section
            className="grid grid-cols-1 gap-4
            sm:grid-cols-2 xl:grid-cols-4"
          >
            <StatCard
              title="Total tasks"
              value={String(visibleTasks.length)}
              detail="Across selected workspace"
              icon={<ListTodo size={20} />}
              iconBg="bg-[#EEEAFB]"
              iconColor="text-[#5146A5]"
            />

            <StatCard
              title="Completed"
              value={String(completedTasks)}
              detail="Tasks finished"
              icon={<CheckCircle2 size={20} />}
              iconBg="bg-[#E7F5EF]"
              iconColor="text-[#16A36A]"
            />

            <StatCard
              title="In progress"
              value={String(inProgressTasks)}
              detail="Currently being worked on"
              icon={<Activity size={20} />}
              iconBg="bg-[#E9F1FB]"
              iconColor="text-[#2878C8]"
            />

            <StatCard
              title="Overdue"
              value={String(overdueTasks)}
              detail="Require attention"
              icon={<Clock3 size={20} />}
              iconBg="bg-[#FCEBED]"
              iconColor="text-[#DC626B]"
            />
          </section>

          {/* Projects */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold">Your projects</h2>
                <p className="mt-1 text-sm text-[#667085]">
                  Track progress across your workspace.
                </p>
              </div>

              <button
                onClick={() => setActiveNav("Projects")}
                className="text-sm font-semibold text-[#5146A5]
                hover:text-[#42388E]"
              >
                View all
              </button>
            </div>

            <div
              className="grid grid-cols-1 gap-4
              lg:grid-cols-2 2xl:grid-cols-3"
            >
              {projectCards.map((project) => (
                <div
                  key={project.id}
                  className="rounded-xl border border-[#E9EAF0]
                  bg-white p-5 transition-all
                  hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="mb-5 flex items-start justify-between">
                    <div
                      className="flex h-11 w-11 items-center
                      justify-center rounded-xl bg-[#F0EEFA]
                      text-[#5146A5]"
                    >
                      <FolderKanban size={21} />
                    </div>

                    <button className="text-[#98A2B3] hover:text-[#252A36]">
                      •••
                    </button>
                  </div>

                  <h3 className="font-semibold">{project.name}</h3>

                  <p className="mt-1 text-sm text-[#667085]">
                    {project.description}
                  </p>

                  <div
                    className="mt-6 flex items-center justify-between
                    text-xs"
                  >
                    <span className="text-[#667085]">Progress</span>
                    <span className="font-semibold">
                      {project.progress}%
                    </span>
                  </div>

                  <div
                    className="mt-2 h-2 overflow-hidden
                    rounded-full bg-[#EEF0F4]"
                  >
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${project.progress}%`,
                        backgroundColor: "#5146A5",
                      }}
                    />
                  </div>

                  <div
                    className="mt-4 flex items-center justify-between
                    border-t border-[#E9EAF0] pt-4"
                  >
                    <span className="text-xs text-[#667085]">
                      {project.completedTasks} / {project.totalTasks} tasks
                    </span>

                    <Users size={16} className="text-[#98A2B3]" />
                  </div>
                </div>
              ))}

              {!loading && visibleProjects.length === 0 && !apiError && (
                <p className="text-sm text-[#667085]">
                  No projects found in this workspace yet.
                </p>
              )}
            </div>
          </section>

          {/* Tasks and deadline panel */}
          <section className="grid grid-cols-1 gap-5 xl:grid-cols-3">
            <div
              className="overflow-hidden rounded-xl border
              border-[#E9EAF0] bg-white xl:col-span-2"
            >
              <div
                className="flex items-center justify-between
                border-b border-[#E9EAF0] p-5"
              >
                <div>
                  <h2 className="font-bold">Upcoming tasks</h2>
                  <p className="mt-1 text-xs text-[#667085]">
                    Your next tasks and priorities. Click status circle to advance (To Do → In Progress → Done).
                  </p>
                </div>

                <button
                  onClick={() => setActiveNav("My Tasks")}
                  className="text-sm font-semibold text-[#5146A5]"
                >
                  View all
                </button>
              </div>

              {taskActionError && (
                <div className="bg-[#FCEBED] border-b border-[#F6D0D3] px-5 py-2.5 text-xs text-[#C94F5A] flex items-center justify-between">
                  <span>{taskActionError}</span>
                  <button
                    onClick={() => setTaskActionError(null)}
                    className="text-[#C94F5A] hover:text-[#9F323D] font-bold"
                  >
                    ✕
                  </button>
                </div>
              )}

              <div className="divide-y divide-[#E9EAF0]">
                {visibleTasks.map((task) => {
                  const project = visibleProjects.find(
                    (item) => item.id === task.project
                  );

                  const isUpdating = updatingTaskIds.has(task.id);
                  const statusUpper = (task.status || "").toUpperCase();
                  const isDone =
                    statusUpper.includes("DONE") || statusUpper.includes("COMPLETE");
                  const isInProgress = statusUpper.includes("PROGRESS");

                  return (
                    <div
                      key={task.id}
                      className="flex flex-col justify-between gap-3
                      p-5 transition hover:bg-[#FAFAFC] sm:flex-row
                      sm:items-center"
                    >
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() => handleAdvanceStatus(task)}
                          disabled={isUpdating}
                          title={`Status: ${task.status}. Click to advance (${
                            isDone
                              ? "Reset to To Do"
                              : isInProgress
                                ? "Mark as Done"
                                : "Move to In Progress"
                          }).`}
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

                        <div>
                          <p
                            className={`text-sm font-semibold transition-colors ${
                              isDone ? "text-[#98A2B3] line-through" : "text-[#252A36]"
                            }`}
                          >
                            {task.title}
                          </p>

                          <p className="mt-1 text-xs text-[#98A2B3]">
                            {project?.name ?? "Unknown project"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 sm:justify-end">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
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
                          className={`rounded-md px-2.5 py-1 text-[11px]
                          font-semibold
                          ${
                            task.priority.toLowerCase() === "high" ||
                            task.priority.toLowerCase() === "urgent"
                              ? "bg-[#FCEBED] text-[#C94F5A]"
                              : task.priority.toLowerCase() === "medium"
                                ? "bg-[#FFF4E5] text-[#B7791F]"
                                : "bg-[#E7F5EF] text-[#16835A]"
                          }`}
                        >
                          {task.priority}
                        </span>

                        <span
                          className="flex items-center gap-1
                          text-xs text-[#667085]"
                        >
                          <CalendarDays size={14} />

                          {task.due_date
                            ? new Date(task.due_date).toLocaleDateString(
                                "en-IN",
                                {
                                  day: "numeric",
                                  month: "short",
                                }
                              )
                            : "No deadline"}
                        </span>
                      </div>
                    </div>
                  );
                })}

                {!loading && visibleTasks.length === 0 && !apiError && (
                  <div className="p-8 text-center space-y-3">
                    <p className="text-sm text-[#667085]">
                      No tasks found in this workspace.
                    </p>
                    <button
                      onClick={() => setIsCreateTaskOpen(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5146A5] hover:text-[#42388E]"
                    >
                      <Plus size={15} />
                      Create first task
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Right side panel */}
            <div className="space-y-5">
              <div
                className="rounded-xl border border-[#E9EAF0]
                bg-white p-5"
              >
                <h3 className="font-bold">Workspace activity</h3>

                <p className="mt-1 text-xs text-[#667085]">
                  Your workspace at a glance.
                </p>

                <div className="mt-6 space-y-5">
                  <ActivityItem
                    title="Projects"
                    value={String(visibleProjects.length)}
                    icon={<FolderKanban size={17} />}
                  />

                  <ActivityItem
  title="Team members"
  value={membersLoading ? "..." : String(members.length)}
  icon={<Users size={17} />}
/>

                  <ActivityItem
                    title="Tasks with deadlines"
                    value={String(tasksWithDeadlines)}
                    icon={<CalendarDays size={17} />}
                  />
                </div>
              </div>

              <div
                className="rounded-xl border border-[#DDD8F2]
                bg-[#F0EEFA] p-5"
              >
                <div
                  className="mb-3 flex h-10 w-10 items-center
                  justify-center rounded-lg bg-white text-[#5146A5]"
                >
                  <Workflow size={21} />
                </div>

                <h3 className="font-bold text-[#352B78]">
                  Work smarter with TaskFlow
                </h3>

                <p className="mt-2 text-xs leading-5 text-[#625A91]">
                  AI-powered task breakdown and project insights
                  are coming soon.
                </p>

                <span
                  className="mt-4 inline-block rounded-md
                  bg-white px-3 py-1.5 text-xs font-semibold
                  text-[#5146A5]"
                >
                  Coming soon
                </span>
              </div>
            </div>
          </section>
            </>
          )}

          <footer
            className="border-t border-[#E9EAF0] pt-5
            text-center text-xs text-[#98A2B3]"
          >
            TaskFlow · Organize your work. Achieve more.
          </footer>
        </main>
      </div>

      <CreateTaskModal
        isOpen={isCreateTaskOpen}
        onClose={() => {
          setIsCreateTaskOpen(false);
          setPreselectedProjectId("");
        }}
        onTaskCreated={handleTaskCreated}
        projects={visibleProjects}
        members={members}
        workspaceName={currentWorkspace?.name}
        initialProjectId={preselectedProjectId}
      />

      <CreateProjectModal
        isOpen={isCreateProjectOpen}
        onClose={() => setIsCreateProjectOpen(false)}
        onProjectCreated={handleProjectCreated}
        workspaceId={selectedWorkspaceId}
        workspaceName={currentWorkspace?.name}
      />

      <InviteMemberModal
        isOpen={isInviteMemberOpen}
        onClose={() => setIsInviteMemberOpen(false)}
        onMemberAdded={handleMemberAdded}
        workspaceId={selectedWorkspaceId}
        workspaceName={currentWorkspace?.name}
        currentUserRole={currentUserRole}
      />
    </div>
  );
}

function StatCard({
  title,
  value,
  detail,
  icon,
  iconBg,
  iconColor,
}: {
  title: string;
  value: string;
  detail: string;
  icon: ReactNode;
  iconBg: string;
  iconColor: string;
}) {
  return (
    <div
      className="rounded-xl border border-[#E9EAF0]
      bg-white p-5 transition hover:shadow-sm"
    >
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-[#667085]">
          {title}
        </p>

        <div
          className={`flex h-10 w-10 items-center
          justify-center rounded-lg ${iconBg} ${iconColor}`}
        >
          {icon}
        </div>
      </div>

      <p className="mt-4 text-[28px] font-bold tracking-tight">
        {value}
      </p>

      <p className="mt-1 text-xs text-[#98A2B3]">
        {detail}
      </p>
    </div>
  );
}

function ActivityItem({
  title,
  value,
  icon,
}: {
  title: string;
  value: string;
  icon: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-3">
        <div
          className="flex h-9 w-9 items-center justify-center
          rounded-lg bg-[#F0EEFA] text-[#5146A5]"
        >
          {icon}
        </div>

        <span className="text-sm text-[#667085]">
          {title}
        </span>
      </div>

      <span className="font-bold">{value}</span>
    </div>
  );
}