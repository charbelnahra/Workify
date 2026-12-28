"use client";

import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import NotificationBell from "@/components/notifications/NotificationBell";
import DashboardAnalytics from "@/components/dashboard/DashboardAnalytics";
import Link from "next/link";
import { CalendarDays } from "lucide-react";

type User = {
  id: string;
  name: string;
  email: string;
};

type Project = {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
  members: {
    userId: string;
    role: string;
    user: {
      id: string;
      name: string;
      email: string;
    };
  }[];
  _count?: {
    tasks: number;
  };
};

const projectColors = [
  "bg-indigo-500",
  "bg-sky-500",
  "bg-emerald-500",
  "bg-amber-500",
  "bg-rose-500",
  "bg-violet-500",
];

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export default function DashboardPage() {
  const [user, setUser] = useState<User | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function fetchProjects() {
    const response = await fetch("/api/projects", {
      credentials: "include",
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Failed to retrieve projects");
    }

    setProjects(result.projects);
  }

  useEffect(() => {
    async function loadDashboard() {
      try {
        const userResponse = await fetch("/api/auth/me", {
          credentials: "include",
        });

        if (userResponse.status === 401) {
          window.location.href = "/";
          return;
        }

        const userResult = await userResponse.json();

        if (!userResponse.ok) {
          throw new Error(userResult.message || "Failed to retrieve user");
        }

        setUser(userResult.user);
        await fetchProjects();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong");
      } finally {
        setLoading(false);
      }
    }

    loadDashboard();
  }, []);

  async function handleCreateProject(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setCreating(true);

    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          name: projectName,
          description: projectDescription || null,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to create project");
      }

      setProjectName("");
      setProjectDescription("");
      setShowCreateForm(false);

      await fetchProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create project");
    } finally {
      setCreating(false);
    }
  }

  async function handleLogout() {
    setError("");
    setLoggingOut(true);

    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Logout failed");
      }

      window.location.href = "/";
    } catch {
      setError("Could not log out. Please try again.");
      setLoggingOut(false);
    }
  }

  const totalTasks = projects.reduce(
    (total, project) => total + (project._count?.tasks ?? 0),
    0,
  );

  const totalMembers = new Set(
    projects.flatMap((project) =>
      project.members.map((member) => member.userId),
    ),
  ).size;

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F5F6FA]">
        <div className="flex flex-col items-center gap-4">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />
          <p className="text-sm font-medium text-slate-500">
            Preparing your workspace...
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F5F6FA] text-slate-800">
      <div className="flex min-h-screen">
        {/* SIDEBAR */}
        <aside className="hidden w-[250px] shrink-0 flex-col bg-[#202C45] text-white md:flex">
          <div className="flex h-[76px] items-center gap-3 border-b border-white/10 px-7">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white-500">
              <Image
                src="/favicon.svg"
                alt="TaskFlow logo"
                width={28}
                height={28}
                priority
              />
            </div>
            <span className="text-lg font-bold tracking-tight">Workify</span>
          </div>

          <div className="flex-1 px-4 py-7">
            <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[2px] text-slate-400">
              Workspace
            </p>

            <div className="flex items-center gap-3 rounded-xl bg-indigo-500/20 px-3 py-3 text-sm font-semibold text-white">
              <span className="text-lg">▦</span>
              Overview
            </div>
            <Link
              href="/calendar"
              className="mt-2 flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              <CalendarDays size={19} />
              Calendar
            </Link>

            <a
              href="#projects"
              className="mt-2 flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              <span className="text-lg">▤</span>
              My Projects
            </a>

            <div className="mt-9 flex items-center justify-between px-3">
              <p className="text-[10px] font-bold uppercase tracking-[2px] text-slate-400">
                Your workspace
              </p>
              <button
                onClick={() => setShowCreateForm(true)}
                className="text-xl text-slate-300 transition hover:text-white"
                title="Create project"
              >
                +
              </button>
            </div>

            <a
              href="#projects"
              className="mt-3 flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              <span className="text-lg">◈</span>
              All projects
            </a>
          </div>

          <div className="border-t border-white/10 p-4">
            <div className="mb-4 flex items-center gap-3 rounded-xl bg-white/5 p-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-500 text-sm font-bold">
                {getInitials(user?.name || "User")}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{user?.name}</p>
                <p className="truncate text-xs text-slate-400">{user?.email}</p>
              </div>
            </div>

            <button
              onClick={handleLogout}
              disabled={loggingOut}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm text-slate-300 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
            >
              <span>↪</span>
              {loggingOut ? "Logging out..." : "Log out"}
            </button>
          </div>
        </aside>

        {/* MAIN CONTENT */}
        <div className="min-w-0 flex-1">
          {/* TOP BAR */}
          <header className="flex h-[76px] items-center justify-between border-b border-slate-200 bg-white px-5 sm:px-8 lg:px-10">
            <div>
              <p className="text-xs font-medium text-slate-400">
                Workspace / Overview
              </p>
              <h1 className="mt-1 text-lg font-bold text-[#202C45]">
                My Workspace
              </h1>
            </div>

            <div className="flex items-center gap-3">
              <Link
                href="/calendar"
                className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600"
              >
                <CalendarDays size={17} />
                <span className="hidden sm:inline">Calendar</span>
              </Link>

              <NotificationBell />

              <div className="hidden text-right sm:block">
                <p className="text-sm font-semibold text-slate-700">
                  {user?.name}
                </p>
                <p className="text-xs text-slate-400">Workspace member</p>
              </div>

              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">
                {getInitials(user?.name || "User")}
              </div>

              <button
                onClick={handleLogout}
                disabled={loggingOut}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 md:hidden"
              >
                Logout
              </button>
            </div>
          </header>

          <div className="mx-auto max-w-[1400px] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
            {/* WELCOME */}
            <section className="mb-9 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
              <div>
                <p className="mb-2 text-sm font-semibold text-indigo-600">
                  YOUR PRODUCTIVITY SPACE
                </p>
                <h2 className="text-3xl font-bold tracking-tight text-[#202C45] sm:text-[34px]">
                  Good to see you, {user?.name?.split(" ")[0]}!
                </h2>
                <p className="mt-2 text-sm text-slate-500 sm:text-base">
                  Organize your work, manage your projects, and get things done.
                </p>
              </div>

              <button
                onClick={() => setShowCreateForm(!showCreateForm)}
                className="flex items-center justify-center gap-2 self-start rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700 active:scale-[0.98] sm:self-auto"
              >
                <span className="text-lg leading-none">+</span>
                {showCreateForm ? "Close form" : "Create project"}
              </button>
            </section>

            {/* ERROR */}
            {error && (
              <div className="mb-6 flex items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                <p>{error}</p>
                <button
                  onClick={() => setError("")}
                  className="font-bold"
                  aria-label="Dismiss error"
                >
                  ×
                </button>
              </div>
            )}

            {/* STATISTICS */}
            <section className="mb-10 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-slate-500">
                    Total projects
                  </p>
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-xl text-indigo-600">
                    ▦
                  </span>
                </div>
                <p className="mt-3 text-3xl font-bold text-[#202C45]">
                  {projects.length}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Projects you belong to
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-slate-500">
                    Total tasks
                  </p>
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-xl text-sky-600">
                    ✓
                  </span>
                </div>
                <p className="mt-3 text-3xl font-bold text-[#202C45]">
                  {totalTasks}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Across all your projects
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-slate-500">
                    Team members
                  </p>
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-xl text-emerald-600">
                    ♧
                  </span>
                </div>
                <p className="mt-3 text-3xl font-bold text-[#202C45]">
                  {totalMembers}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Unique people across your projects
                </p>
              </div>
            </section>

            {/* WORKSPACE ANALYTICS */}
            <DashboardAnalytics />
            {/* CREATE PROJECT FORM */}
            {showCreateForm && (
              <section className="mb-10 rounded-2xl border border-indigo-100 bg-white p-6 shadow-sm sm:p-8">
                <div className="mb-6">
                  <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                    New workspace project
                  </p>
                  <h3 className="mt-2 text-xl font-bold text-[#202C45]">
                    Create a project
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Give your project a name and a short description.
                  </p>
                </div>

                <form onSubmit={handleCreateProject} className="space-y-5">
                  <div>
                    <label
                      htmlFor="projectName"
                      className="mb-2 block text-sm font-semibold text-slate-700"
                    >
                      Project name
                    </label>
                    <input
                      id="projectName"
                      type="text"
                      placeholder="e.g. Website redesign"
                      value={projectName}
                      onChange={(e) => setProjectName(e.target.value)}
                      minLength={2}
                      maxLength={100}
                      required
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="projectDescription"
                      className="mb-2 block text-sm font-semibold text-slate-700"
                    >
                      Description
                      <span className="ml-2 font-normal text-slate-400">
                        Optional
                      </span>
                    </label>
                    <textarea
                      id="projectDescription"
                      placeholder="What is this project about?"
                      value={projectDescription}
                      onChange={(e) => setProjectDescription(e.target.value)}
                      maxLength={500}
                      rows={3}
                      className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
                    />
                  </div>

                  <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                    <button
                      type="button"
                      onClick={() => setShowCreateForm(false)}
                      className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={creating}
                      className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {creating ? "Creating project..." : "Create project"}
                    </button>
                  </div>
                </form>
              </section>
            )}

            {/* PROJECTS */}
            <section id="projects">
              <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                <div>
                  <h3 className="text-xl font-bold text-[#202C45]">
                    Your projects
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    All the projects you're working on.
                  </p>
                </div>
                <p className="text-sm font-medium text-slate-400">
                  {projects.length}{" "}
                  {projects.length === 1 ? "project" : "projects"}
                </p>
              </div>

              {projects.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-3xl text-indigo-600">
                    ▦
                  </div>
                  <h3 className="mt-5 text-lg font-bold text-[#202C45]">
                    Your workspace starts here
                  </h3>
                  <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">
                    Create your first project to organize tasks, invite your
                    team, and collaborate in one place.
                  </p>
                  <button
                    onClick={() => setShowCreateForm(true)}
                    className="mt-6 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700"
                  >
                    + Create your first project
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {projects.map((project, index) => (
                    <article
                      key={project.id}
                      className="group overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition duration-200 hover:-translate-y-1 hover:border-indigo-200 hover:shadow-xl hover:shadow-slate-200/60"
                    >
                      <div
                        className={`h-1.5 w-full ${projectColors[index % projectColors.length]}`}
                      />

                      <div className="p-5 sm:p-6">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-lg font-bold text-indigo-600">
                            {project.name.charAt(0).toUpperCase()}
                          </div>
                          <span className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700">
                            Active
                          </span>
                        </div>

                        <h4 className="mt-5 truncate text-lg font-bold text-[#202C45] transition group-hover:text-indigo-600">
                          {project.name}
                        </h4>

                        <p className="mt-2 min-h-[42px] text-sm leading-6 text-slate-500">
                          {project.description || "No description provided."}
                        </p>

                        <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-5">
                          <div>
                            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                              Team
                            </p>
                            <div className="mt-2 flex items-center">
                              {project.members.slice(0, 4).map((member, i) => (
                                <div
                                  key={member.userId}
                                  title={member.user.name}
                                  className={`-ml-2 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white text-[10px] font-bold text-white first:ml-0 ${
                                    projectColors[i % projectColors.length]
                                  }`}
                                >
                                  {getInitials(member.user.name)}
                                </div>
                              ))}
                              {project.members.length > 4 && (
                                <span className="ml-1 text-xs font-semibold text-slate-500">
                                  +{project.members.length - 4}
                                </span>
                              )}
                              {project.members.length === 0 && (
                                <span className="text-xs text-slate-400">
                                  No members
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="text-right">
                            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                              Tasks
                            </p>
                            <p className="mt-2 text-sm font-bold text-[#202C45]">
                              {project._count?.tasks ?? 0}
                            </p>
                          </div>
                        </div>

                        <button
                          onClick={() => {
                            window.location.href = `/projects/${project.id}`;
                          }}
                          className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 py-3 text-sm font-semibold text-slate-700 transition hover:border-indigo-600 hover:bg-indigo-600 hover:text-white"
                        >
                          Open project
                          <span className="text-base">→</span>
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <footer className="mt-12 border-t border-slate-200 pt-6 text-center text-xs text-slate-400">
              Workify · Organize work. Collaborate better.
            </footer>
          </div>
        </div>
      </div>
    </main>
  );
}
