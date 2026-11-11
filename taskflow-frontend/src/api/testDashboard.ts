import { getWorkspaces } from "./workspaces";
import { getProjects } from "./projects";
import { getTasks } from "./tasks";

export async function testDashboardAPI() {
  try {
    const [workspaces, projects, tasks] = await Promise.all([
      getWorkspaces(),
      getProjects(),
      getTasks(),
    ]);

    console.log("Workspaces:", workspaces);
    console.log("Projects:", projects);
    console.log("Tasks:", tasks);

    console.log("API counts:", {
      workspaces: workspaces.length,
      projects: projects.length,
      tasks: tasks.length,
    });
  } catch (error) {
    console.error("Dashboard API error:", error);
  }
}