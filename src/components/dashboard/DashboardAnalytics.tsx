
"use client";

import { useCallback, useEffect, useState } from "react";
import type { ElementType } from "react";
import { useWebSocket } from "@/components/providers/WebSocketProvider";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock3,
  FolderKanban,
  ListTodo,
  Target,
  TrendingUp,
  RefreshCw,
  ArrowUpRight,
  BarChart3,
} from "lucide-react";

type ProjectProgress = {
  id: string;
  name: string;
  totalTasks: number;
  completedTasks: number;
  completionRate?: number;
  progress?: number;
};

type Analytics = {
  totalProjects: number;
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  pendingTasks: number;
  overdueTasks: number;
  completionRate?: number;
  priorityCounts?: {
    LOW?: number;
    MEDIUM?: number;
    HIGH?: number;
    URGENT?: number;
  };
  projectProgress?: ProjectProgress[];
};

const statusColors = {
  completed: "bg-emerald-500",
  inProgress: "bg-indigo-500",
  pending: "bg-amber-400",
};

function safeNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.floor(value))
    : 0;
}

function safePercentage(value: unknown): number {
  return Math.min(100, safeNumber(value));
}

function getCompletionRate(
  completed: number,
  total: number,
  providedRate?: number,
) {
  if (typeof providedRate === "number" && Number.isFinite(providedRate)) {
    return safePercentage(providedRate);
  }

  return total > 0 ? Math.round((completed / total) * 100) : 0;
}

const cardClass =
  "rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-colors dark:border-slate-700 dark:bg-slate-800";

const headingClass = "font-bold text-[#202C45] dark:text-slate-100";
const mutedClass = "text-slate-500 dark:text-slate-400";

export default function DashboardAnalytics() {
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const { lastEvent, joinProject, leaveProject } = useWebSocket();

  const fetchAnalytics = useCallback(async (refresh = false) => {
    try {
      if (refresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await fetch("/api/dashboard/analytics", {
        credentials: "include",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || result.error || "Could not load analytics.",
        );
      }

      if (!result.analytics || typeof result.analytics !== "object") {
        throw new Error("Analytics data is unavailable.");
      }

      setAnalytics(result.analytics);
    } catch (err) {
      console.error("Dashboard analytics error:", err);

      setError(
        err instanceof Error ? err.message : "Could not load analytics.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Join project rooms to receive real-time updates.
  useEffect(() => {
    let mounted = true;
    let joinedProjectIds: string[] = [];

    async function joinAllProjects() {
      try {
        const response = await fetch("/api/projects", {
          credentials: "include",
          cache: "no-store",
        });

        if (!response.ok) return;

        const result = await response.json();

        if (!mounted) return;

        const projects = Array.isArray(result.projects)
          ? result.projects
          : [];

        joinedProjectIds = projects
          .map((project: { id: string }) => project.id)
          .filter((id: string) => typeof id === "string");

        joinedProjectIds.forEach(joinProject);
      } catch (error) {
        console.error("Failed to join analytics project rooms:", error);
      }
    }

    joinAllProjects();

    return () => {
      mounted = false;
      joinedProjectIds.forEach(leaveProject);
    };
  }, [joinProject, leaveProject]);

  // Refresh analytics when project or task data changes.
  useEffect(() => {
    if (!lastEvent) return;

    const refreshEvents = [
      "PROJECT_CREATED",
      "PROJECT_UPDATED",
      "PROJECT_DELETED",
      "TASK_CREATED",
      "TASK_UPDATED",
      "TASK_MOVED",
      "TASK_DELETED",
    ];

    if (!refreshEvents.includes(lastEvent.type)) return;

    fetchAnalytics(true);
  }, [lastEvent, fetchAnalytics]);

  // Refresh when the browser tab becomes visible again.
  useEffect(() => {
    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        fetchAnalytics(true);
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchAnalytics]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  if (loading) {
    return (
      <section className="mb-10 space-y-5">
        <div>
          <div className="h-3 w-32 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
          <div className="mt-3 h-6 w-52 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800"
            />
          ))}
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {[1, 2].map((item) => (
            <div
              key={item}
              className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800"
            />
          ))}
        </div>
      </section>
    );
  }

  if (!analytics) {
    return (
      <section className="mb-10 rounded-2xl border border-red-100 bg-white p-6 shadow-sm dark:border-red-900 dark:bg-slate-800">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-red-50 p-2 text-red-600 dark:bg-red-500/15 dark:text-red-400">
            <AlertCircle size={20} />
          </div>

          <div className="flex-1">
            <h3 className={headingClass}>Unable to load analytics</h3>

            <p className={`mt-1 text-sm ${mutedClass}`}>
              {error || "Analytics data is unavailable."}
            </p>

            <button
              onClick={() => fetchAnalytics()}
              className="mt-4 flex items-center gap-2 rounded-xl bg-[#202C45] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#303f60] dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              <RefreshCw size={15} />
              Try again
            </button>
          </div>
        </div>
      </section>
    );
  }

  const totalProjects = safeNumber(analytics.totalProjects);
  const totalTasks = safeNumber(analytics.totalTasks);
  const completedTasks = safeNumber(analytics.completedTasks);
  const inProgressTasks = safeNumber(analytics.inProgressTasks);
  const pendingTasks = safeNumber(analytics.pendingTasks);
  const overdueTasks = safeNumber(analytics.overdueTasks);

  const completionRate = getCompletionRate(
    completedTasks,
    totalTasks,
    analytics.completionRate,
  );

  const priorities = analytics.priorityCounts ?? {};

  const projects = Array.isArray(analytics.projectProgress)
    ? analytics.projectProgress
    : [];

  const statusItems = [
    {
      label: "Completed",
      count: completedTasks,
      color: statusColors.completed,
      textColor: "text-emerald-600 dark:text-emerald-400",
    },
    {
      label: "In progress",
      count: inProgressTasks,
      color: statusColors.inProgress,
      textColor: "text-indigo-600 dark:text-indigo-400",
    },
    {
      label: "To do",
      count: pendingTasks,
      color: statusColors.pending,
      textColor: "text-amber-600 dark:text-amber-400",
    },
  ];

  const statusTotal = statusItems.reduce((sum, item) => sum + item.count, 0);

  const priorityItems = [
    {
      label: "Urgent",
      count: safeNumber(priorities.URGENT),
      color: "bg-rose-500",
      text: "text-rose-600 dark:text-rose-400",
    },
    {
      label: "High",
      count: safeNumber(priorities.HIGH),
      color: "bg-orange-500",
      text: "text-orange-600 dark:text-orange-400",
    },
    {
      label: "Medium",
      count: safeNumber(priorities.MEDIUM),
      color: "bg-amber-400",
      text: "text-amber-600 dark:text-amber-400",
    },
    {
      label: "Low",
      count: safeNumber(priorities.LOW),
      color: "bg-sky-500",
      text: "text-sky-600 dark:text-sky-400",
    },
  ];

  return (
    <section className="mb-10 space-y-6">
      {/* HEADER */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            Performance overview
          </p>

          <h3 className="mt-2 text-xl font-bold text-[#202C45] dark:text-slate-100">
            Workspace analytics
          </h3>

          <p className={`mt-1 text-sm ${mutedClass}`}>
            Track your team's productivity and project progress.
          </p>
        </div>

        <button
          onClick={() => fetchAnalytics(true)}
          disabled={refreshing}
          className="flex w-fit items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-600 shadow-sm transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:bg-indigo-500/10 dark:hover:text-indigo-400"
        >
          <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-900 dark:bg-amber-950/30">
          <p className="text-sm text-amber-800 dark:text-amber-300">
            Could not refresh the latest analytics. Showing previously loaded
            data.
          </p>

          <button
            onClick={() => fetchAnalytics(true)}
            className="shrink-0 text-sm font-semibold text-amber-800 hover:underline dark:text-amber-300"
          >
            Retry
          </button>
        </div>
      )}

      {/* SUMMARY CARDS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="Completed tasks"
          value={completedTasks}
          description="Successfully finished"
          icon={CheckCircle2}
          iconColor="text-emerald-600 dark:text-emerald-400"
          iconBackground="bg-emerald-50 dark:bg-emerald-500/15"
        />

        <SummaryCard
          label="In progress"
          value={inProgressTasks}
          description="Currently being worked on"
          icon={Clock3}
          iconColor="text-indigo-600 dark:text-indigo-400"
          iconBackground="bg-indigo-50 dark:bg-indigo-500/15"
        />

        <SummaryCard
          label="Pending tasks"
          value={pendingTasks}
          description="Waiting to be started"
          icon={ListTodo}
          iconColor="text-amber-600 dark:text-amber-400"
          iconBackground="bg-amber-50 dark:bg-amber-500/15"
        />

        <SummaryCard
          label="Overdue tasks"
          value={overdueTasks}
          description="Past their due date"
          icon={AlertCircle}
          iconColor="text-rose-600 dark:text-rose-400"
          iconBackground="bg-rose-50 dark:bg-rose-500/15"
        />
      </div>

      {/* COMPLETION AND STATUS */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* COMPLETION RATE */}
        <div className={cardClass}>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Target className="text-indigo-600 dark:text-indigo-400" size={20} />
              <h4 className={headingClass}>Overall completion</h4>
            </div>

            <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
              Workspace
            </span>
          </div>

          <div className="mt-7 flex items-center justify-between">
            <div>
              <p className="text-4xl font-bold text-[#202C45] dark:text-slate-100">
                {completionRate}%
              </p>

              <p className={`mt-1 text-sm ${mutedClass}`}>
                Tasks completed
              </p>
            </div>

            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-500/15">
              <TrendingUp className="text-indigo-600 dark:text-indigo-400" size={30} />
            </div>
          </div>

          <div
            className="mt-6 h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700"
            role="progressbar"
            aria-label="Overall task completion"
            aria-valuenow={completionRate}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-indigo-600 transition-all duration-700"
              style={{ width: `${completionRate}%` }}
            />
          </div>

          <div className={`mt-3 flex flex-wrap items-center justify-between gap-2 text-xs ${mutedClass}`}>
            <span>
              {completedTasks} of {totalTasks} tasks completed
            </span>
            <span>{Math.max(0, totalTasks - completedTasks)} remaining</span>
          </div>
        </div>

        {/* TASK DISTRIBUTION */}
        <div className={cardClass}>
          <div className="flex items-center gap-2">
            <BarChart3 className="text-indigo-600 dark:text-indigo-400" size={20} />
            <h4 className={headingClass}>Task distribution</h4>
          </div>

          <p className={`mt-1 text-sm ${mutedClass}`}>
            Breakdown by current status.
          </p>

          <div className="mt-6 flex h-4 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
            {statusItems.map((item) => (
              <div
                key={item.label}
                className={`${item.color} transition-all duration-500`}
                style={{
                  width:
                    statusTotal === 0
                      ? "0%"
                      : `${(item.count / statusTotal) * 100}%`,
                }}
                title={`${item.label}: ${item.count}`}
              />
            ))}
          </div>

          <div className="mt-6 space-y-4">
            {statusItems.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <span className={`h-3 w-3 rounded-full ${item.color}`} />
                  <span className={`text-sm ${mutedClass}`}>{item.label}</span>
                </div>

                <span className={`text-sm font-bold ${item.textColor}`}>
                  {item.count}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* PRIORITY BREAKDOWN */}
      <div className={cardClass}>
        <div className="mb-5 flex items-center gap-2">
          <AlertCircle className="text-indigo-600 dark:text-indigo-400" size={20} />

          <div>
            <h4 className={headingClass}>Tasks by priority</h4>
            <p className={`mt-1 text-xs ${mutedClass}`}>
              Understand where your team's attention is needed.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {priorityItems.map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-slate-100 p-4 transition hover:border-slate-200 dark:border-slate-700 dark:hover:border-slate-600"
            >
              <div className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full ${item.color}`} />
                <span className={`text-sm ${mutedClass}`}>{item.label}</span>
              </div>

              <p className={`mt-3 text-2xl font-bold ${item.text}`}>
                {item.count}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* PROJECT PROGRESS */}
      <div className={cardClass}>
        <div className="mb-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FolderKanban className="text-indigo-600 dark:text-indigo-400" size={20} />

            <div>
              <h4 className={headingClass}>Project progress</h4>

              <p className={`mt-1 text-xs ${mutedClass}`}>
                Completion rate for each project.
              </p>
            </div>
          </div>

          <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
            {totalProjects} projects
          </span>
        </div>

        {projects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center dark:border-slate-700">
            <FolderKanban className="mx-auto mb-3 text-slate-300 dark:text-slate-600" size={28} />
            <p className={`font-medium ${headingClass}`}>No projects yet</p>
            <p className={`mt-1 text-sm ${mutedClass}`}>
              Create a project to start tracking its progress.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {projects.map((project) => {
              const completed = safeNumber(project.completedTasks);
              const total = safeNumber(project.totalTasks);

              const rate = getCompletionRate(
                completed,
                total,
                project.completionRate ?? project.progress,
              );

              return (
                <Link
                  key={project.id}
                  href={`/projects/${project.id}`}
                  className="group block rounded-xl border border-slate-100 p-4 transition hover:border-indigo-200 hover:bg-indigo-50/30 dark:border-slate-700 dark:hover:border-indigo-500 dark:hover:bg-indigo-500/5"
                >
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#202C45] transition group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-400">
                        {project.name}
                      </p>

                      <p className={`mt-1 text-xs ${mutedClass}`}>
                        {completed} of {total} tasks completed
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-sm font-bold text-indigo-600 dark:text-indigo-400">
                        {rate}%
                      </span>

                      <ArrowUpRight
                        size={16}
                        className="text-slate-300 transition group-hover:text-indigo-600 dark:text-slate-500 dark:group-hover:text-indigo-400"
                      />
                    </div>
                  </div>

                  <div
                    className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700"
                    role="progressbar"
                    aria-label={`${project.name} completion`}
                    aria-valuenow={rate}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className="h-full rounded-full bg-indigo-500 transition-all duration-700"
                      style={{ width: `${rate}%` }}
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        <Link
          href="/my-projects"
          className="mt-5 flex items-center justify-center gap-2 rounded-xl border border-slate-200 py-3 text-sm font-semibold text-slate-600 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:bg-indigo-500/10 dark:hover:text-indigo-400"
        >
          View all projects
          <ArrowUpRight size={16} />
        </Link>
      </div>

      {/* WORKSPACE SUMMARY */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-100 bg-indigo-50/50 px-5 py-4 dark:border-indigo-900 dark:bg-indigo-950/30">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-white p-2 text-indigo-600 shadow-sm dark:bg-slate-800 dark:text-indigo-400">
            <Activity size={19} />
          </div>

          <div>
            <p className="text-sm font-semibold text-[#202C45] dark:text-slate-100">
              Workspace overview
            </p>
            <p className={`text-xs ${mutedClass}`}>
              Your projects and tasks at a glance.
            </p>
          </div>
        </div>

        <div className="flex gap-5">
          <div>
            <p className="text-lg font-bold text-[#202C45] dark:text-slate-100">
              {totalProjects}
            </p>
            <p className={`text-xs ${mutedClass}`}>Projects</p>
          </div>

          <div>
            <p className="text-lg font-bold text-[#202C45] dark:text-slate-100">
              {totalTasks}
            </p>
            <p className={`text-xs ${mutedClass}`}>Tasks</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function SummaryCard({
  label,
  value,
  description,
  icon: Icon,
  iconColor,
  iconBackground,
}: {
  label: string;
  value: number;
  description: string;
  icon: ElementType;
  iconColor: string;
  iconBackground: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-700 dark:bg-slate-800">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
          {label}
        </span>

        <div className={`rounded-xl p-2 ${iconBackground} ${iconColor}`}>
          <Icon size={20} />
        </div>
      </div>

      <p className="mt-3 text-3xl font-bold text-[#202C45] dark:text-slate-100">
        {value}
      </p>

      <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
        {description}
      </p>
    </div>
  );
}
