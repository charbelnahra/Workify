"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  FolderKanban,
  ListTodo,
  Users,
  Plus,
  ArrowRight,
  CheckCircle2,
  CalendarDays,
  ClipboardList,
  TrendingUp,
  RefreshCw,
} from "lucide-react";

import WorkspaceLayout, {
  useWorkspace,
} from "@/components/dashboard/WorkspaceLayout";

import DashboardAnalytics from "@/components/dashboard/DashboardAnalytics";
import RecentlyOpenedProjects from "@/components/dashboard/RecentlyOpenedProjects";
import ProjectDependencyGraph from "@/components/dashboard/ProjectDependencyGraph";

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

type ProjectProgress = {
  id: string;
  name: string;
  totalTasks: number;
  completedTasks: number;
  progress: number;
};

type ProgressData = {
  projects: ProjectProgress[];
  totalTasks: number;
  completedTasks: number;
  overallProgress: number;
};

const initialProgressData: ProgressData = {
  projects: [],
  totalTasks: 0,
  completedTasks: 0,
  overallProgress: 0,
};

function OverviewContent() {
  const { user } = useWorkspace();

  const [projects, setProjects] = useState<Project[]>([]);
  const [progressData, setProgressData] =
    useState<ProgressData>(initialProgressData);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const fetchDashboardData = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const [projectsResponse, progressResponse] = await Promise.all([
        fetch("/api/projects", {
          credentials: "include",
          cache: "no-store",
        }),
        fetch("/api/dashboard/project-progress", {
          credentials: "include",
          cache: "no-store",
        }),
      ]);

      const [projectsResult, progressResult] = await Promise.all([
        projectsResponse.json(),
        progressResponse.json(),
      ]);

      if (!projectsResponse.ok) {
        throw new Error(
          projectsResult.message || "Failed to retrieve projects.",
        );
      }

      if (!progressResponse.ok) {
        throw new Error(
          progressResult.message || "Failed to retrieve project progress.",
        );
      }

      setProjects(
        Array.isArray(projectsResult.projects) ? projectsResult.projects : [],
      );

      setProgressData({
        projects: Array.isArray(progressResult.projects)
          ? progressResult.projects
          : [],
        totalTasks: Number(progressResult.totalTasks) || 0,
        completedTasks: Number(progressResult.completedTasks) || 0,
        overallProgress: Math.min(
          100,
          Math.max(0, Number(progressResult.overallProgress) || 0),
        ),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  useEffect(() => {
    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        fetchDashboardData(true);
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchDashboardData]);

  const totalMembers = new Set(
    projects.flatMap((project) =>
      Array.isArray(project.members)
        ? project.members.map((member) => member.userId)
        : [],
    ),
  ).size;

  const completedTasks = progressData.completedTasks;
  const totalTasks = progressData.totalTasks;
  const overallProgress = progressData.overallProgress;

  return (
    <>
      {/* WELCOME */}
      <section className="mb-7 flex flex-col gap-4 sm:mb-9 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
        <div className="min-w-0">
          <p className="mb-2 text-xs font-semibold tracking-wider text-indigo-600 dark:text-indigo-400 sm:text-sm">
            YOUR PRODUCTIVITY SPACE
          </p>

          <h2 className="text-2xl font-bold tracking-tight text-[#202C45] dark:text-slate-100 sm:text-3xl lg:text-[34px]">
            Good to see you, {user?.name?.split(" ")[0] || "there"}!
          </h2>

          <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400 sm:text-base">
            Here's an overview of your workspace and projects.
          </p>
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto sm:gap-3">
          <button
            type="button"
            onClick={() => fetchDashboardData(true)}
            disabled={loading || refreshing}
            title="Refresh dashboard"
            aria-label="Refresh dashboard"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:bg-slate-700"
          >
            <RefreshCw size={18} className={refreshing ? "animate-spin" : ""} />
          </button>

          <Link
            href="/my-projects?create=1"
            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700 active:scale-[0.98] sm:flex-none sm:px-5"
          >
            <Plus size={18} />
            Create project
          </Link>
        </div>
      </section>

      {/* ERROR */}
      {error && (
        <div className="mb-6 flex flex-col justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300 sm:flex-row sm:items-center">
          <p>{error}</p>

          <button
            type="button"
            onClick={() => fetchDashboardData(true)}
            className="shrink-0 font-semibold underline underline-offset-2"
          >
            Try again
          </button>
        </div>
      )}

      {/* STATISTICS */}
      <section className="mb-7 grid grid-cols-2 gap-3 sm:mb-8 sm:gap-4 xl:grid-cols-4">
        {[
          {
            label: "Total projects",
            value: projects.length,
            description: "Projects you belong to",
            icon: FolderKanban,
            color:
              "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400",
          },
          {
            label: "Total tasks",
            value: totalTasks,
            description: "Across all your projects",
            icon: ListTodo,
            color:
              "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400",
          },
          {
            label: "Completed tasks",
            value: completedTasks,
            description: "Tasks marked as done",
            icon: CheckCircle2,
            color:
              "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400",
          },
          {
            label: "Team members",
            value: totalMembers,
            description: "Unique people across your projects",
            icon: Users,
            color:
              "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400",
          },
        ].map((stat) => {
          const Icon = stat.icon;

          return (
            <div
              key={stat.label}
              className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm transition-colors dark:border-slate-700 dark:bg-slate-800 sm:p-5"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  {stat.label}
                </p>

                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:h-10 sm:w-10 ${stat.color}`}
                >
                  <Icon size={21} />
                </span>
              </div>

              <p className="mt-3 break-words text-2xl font-bold text-[#202C45] dark:text-slate-100 sm:text-3xl">
                {loading ? "—" : stat.value}
              </p>

              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                {stat.description}
              </p>
            </div>
          );
        })}
      </section>

      {/* OVERALL PROGRESS */}
      <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-colors dark:border-slate-700 dark:bg-slate-800 sm:p-7">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
              <TrendingUp size={21} />
            </span>

            <div>
              <h3 className="font-bold text-[#202C45] dark:text-slate-100">
                Overall progress
              </h3>
              <p className="text-xs text-slate-400 dark:text-slate-500">
                Completion across all your projects
              </p>
            </div>
          </div>

          <div className="sm:text-right">
            <p className="text-3xl font-bold text-indigo-600 dark:text-indigo-400">
              {loading ? "—" : `${overallProgress}%`}
            </p>

            <p className="text-xs text-slate-400 dark:text-slate-500">
              {loading
                ? "Calculating progress..."
                : `${completedTasks} of ${totalTasks} tasks completed`}
            </p>
          </div>
        </div>

        <div className="mt-6 h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
          <div
            className="h-full rounded-full bg-indigo-600 transition-all duration-700"
            style={{ width: `${loading ? 0 : overallProgress}%` }}
          />
        </div>

        {!loading && totalTasks === 0 && (
          <p className="mt-3 text-xs text-slate-400 dark:text-slate-500">
            Create tasks in your projects to start tracking progress.
          </p>
        )}
      </section>

      {/* PROJECT PROGRESS */}
      <section className="mb-10">
        <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h3 className="text-xl font-bold text-[#202C45] dark:text-slate-100">
              Project progress
            </h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Track how each of your projects is progressing.
            </p>
          </div>

          <Link
            href="/my-projects"
            className="flex items-center gap-1 text-sm font-semibold text-indigo-600 transition hover:text-indigo-800 dark:text-indigo-400 dark:hover:text-indigo-300"
          >
            All projects
            <ArrowRight size={16} />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
            {[1, 2].map((item) => (
              <div
                key={item}
                className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800"
              />
            ))}
          </div>
        ) : progressData.projects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center dark:border-slate-600 dark:bg-slate-800">
            <FolderKanban
              size={30}
              className="mx-auto text-slate-400 dark:text-slate-500"
            />

            <p className="mt-3 font-semibold text-[#202C45] dark:text-slate-100">
              No projects yet
            </p>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Create your first project to start tracking its progress.
            </p>

            <Link
              href="/my-projects?create=1"
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
            >
              <Plus size={16} />
              Create project
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
            {progressData.projects.map((project) => {
              const progress = Math.min(
                100,
                Math.max(0, Number(project.progress) || 0),
              );

              return (
                <Link
                  key={project.id}
                  href={`/projects/${project.id}`}
                  className="group rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-lg dark:border-slate-700 dark:bg-slate-800 dark:hover:border-indigo-500"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="truncate font-bold text-[#202C45] transition group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-400">
                        {project.name}
                      </h4>

                      <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                        {project.completedTasks} of {project.totalTasks} tasks
                        completed
                      </p>
                    </div>

                    <span className="shrink-0 text-lg font-bold text-indigo-600 dark:text-indigo-400">
                      {progress}%
                    </span>
                  </div>

                  <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
                    <div
                      className="h-full rounded-full bg-indigo-500 transition-all duration-700"
                      style={{ width: `${progress}%` }}
                    />
                  </div>

                  <div className="mt-4 flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
                      {project.totalTasks === 0
                        ? "No tasks yet"
                        : progress === 100
                          ? "All tasks completed"
                          : "In progress"}
                    </span>

                    <ArrowRight
                      size={16}
                      className="text-slate-400 transition group-hover:translate-x-1 group-hover:text-indigo-600 dark:text-slate-500 dark:group-hover:text-indigo-400"
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* PROJECT DEPENDENCY GRAPH */}
      <ProjectDependencyGraph
        projects={projects.map((project) => ({
          id: project.id,
          name: project.name,
        }))}
      />

      {/* QUICK ACTIONS */}
      <section className="mb-10">
        <div className="mb-5">
          <h3 className="text-xl font-bold text-[#202C45] dark:text-slate-100">
            Quick actions
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Jump straight to the things you need.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 sm:gap-4">
          <Link
            href="/my-projects?create=1"
            className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm transition hover:-translate-y-1 hover:border-indigo-200 hover:shadow-lg dark:border-slate-700 dark:bg-slate-800 dark:hover:border-indigo-500"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
              <Plus size={23} />
            </span>

            <div className="min-w-0">
              <p className="font-bold text-[#202C45] dark:text-slate-100">
                Create project
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Start something new
              </p>
            </div>

            <ArrowRight
              size={17}
              className="ml-auto text-slate-400 transition group-hover:translate-x-1 group-hover:text-indigo-600 dark:text-slate-500 dark:group-hover:text-indigo-400"
            />
          </Link>

          <Link
            href="/my-tasks"
            className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:border-indigo-200 hover:shadow-lg dark:border-slate-700 dark:bg-slate-800 dark:hover:border-indigo-500"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400">
              <ClipboardList size={23} />
            </span>

            <div className="min-w-0">
              <p className="font-bold text-[#202C45] dark:text-slate-100">
                My tasks
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Review your workload
              </p>
            </div>

            <ArrowRight
              size={17}
              className="ml-auto text-slate-400 transition group-hover:translate-x-1 group-hover:text-indigo-600 dark:text-slate-500 dark:group-hover:text-indigo-400"
            />
          </Link>

          <Link
            href="/calendar"
            className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:border-indigo-200 hover:shadow-lg dark:border-slate-700 dark:bg-slate-800 dark:hover:border-indigo-500"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
              <CalendarDays size={23} />
            </span>

            <div className="min-w-0">
              <p className="font-bold text-[#202C45] dark:text-slate-100">
                Open calendar
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Check upcoming deadlines
              </p>
            </div>

            <ArrowRight
              size={17}
              className="ml-auto text-slate-400 transition group-hover:translate-x-1 group-hover:text-indigo-600 dark:text-slate-500 dark:group-hover:text-indigo-400"
            />
          </Link>
        </div>
      </section>

      {/* ANALYTICS */}
      <DashboardAnalytics />

      {/* RECENTLY OPENED PROJECTS */}
      <RecentlyOpenedProjects />

      {/* PROJECTS SHORTCUT */}
      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
              <FolderKanban size={21} />
            </div>

            <div>
              <h3 className="font-bold text-[#202C45] dark:text-slate-100">
                Manage your projects
              </h3>

              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                View projects, manage your teams, and organize your work.
              </p>
            </div>
          </div>

          <Link
            href="/my-projects"
            className="flex shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:bg-slate-700 dark:hover:text-indigo-400"
          >
            View projects
            <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      <footer className="mt-12 border-t border-slate-200 pt-6 text-center text-xs text-slate-400 dark:border-slate-700 dark:text-slate-500">
        Workify · Organize work. Collaborate better.
      </footer>
    </>
  );
}

export default function DashboardPage() {
  return (
    <WorkspaceLayout>
      <OverviewContent />
    </WorkspaceLayout>
  );
}
