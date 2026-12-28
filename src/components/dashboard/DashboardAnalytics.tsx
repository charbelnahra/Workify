"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock3,
  FolderKanban,
  ListTodo,
  Target,
  TrendingUp,
} from "lucide-react";

type ProjectProgress = {
  id: string;
  name: string;
  totalTasks: number;
  completedTasks: number;
  completionRate: number;
};

type Analytics = {
  totalProjects: number;
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  pendingTasks: number;
  overdueTasks: number;
  completionRate: number;
  priorityCounts: {
    LOW: number;
    MEDIUM: number;
    HIGH: number;
    URGENT: number;
  };
  projectProgress: ProjectProgress[];
};

const statusColors = {
  completed: "bg-emerald-500",
  inProgress: "bg-indigo-500",
  pending: "bg-amber-400",
};

export default function DashboardAnalytics() {
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function fetchAnalytics() {
      try {
        const response = await fetch("/api/dashboard/analytics", {
          credentials: "include",
          cache: "no-store",
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || "Could not load analytics.");
        }

        if (active) {
          setAnalytics(result.analytics);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Could not load analytics.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchAnalytics();

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <section className="mb-10 rounded-2xl border border-slate-200 bg-white p-8">
        <div className="flex items-center gap-3 text-sm text-slate-500">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-100 border-t-indigo-600" />
          Loading your analytics...
        </div>
      </section>
    );
  }

  if (error || !analytics) {
    return (
      <section className="mb-10 rounded-2xl border border-red-200 bg-red-50 p-5">
        <div className="flex items-center gap-2 text-sm font-medium text-red-700">
          <AlertCircle size={18} />
          {error || "Analytics are unavailable."}
        </div>
      </section>
    );
  }

  const statusItems = [
    {
      label: "Completed",
      count: analytics.completedTasks,
      color: statusColors.completed,
      textColor: "text-emerald-600",
    },
    {
      label: "In progress",
      count: analytics.inProgressTasks,
      color: statusColors.inProgress,
      textColor: "text-indigo-600",
    },
    {
      label: "To do",
      count: analytics.pendingTasks,
      color: statusColors.pending,
      textColor: "text-amber-600",
    },
  ];

  const priorityItems = [
    {
      label: "Urgent",
      count: analytics.priorityCounts.URGENT,
      color: "bg-rose-500",
    },
    {
      label: "High",
      count: analytics.priorityCounts.HIGH,
      color: "bg-orange-500",
    },
    {
      label: "Medium",
      count: analytics.priorityCounts.MEDIUM,
      color: "bg-amber-400",
    },
    {
      label: "Low",
      count: analytics.priorityCounts.LOW,
      color: "bg-sky-500",
    },
  ];

  return (
    <section className="mb-10 space-y-6">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            Performance overview
          </p>
          <h3 className="mt-2 text-xl font-bold text-[#202C45]">
            Workspace analytics
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Track your team's productivity and project progress.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
          <Activity size={15} />
          Live data on page load
        </div>
      </div>

      {/* SUMMARY CARDS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              Completed tasks
            </span>
            <CheckCircle2 className="text-emerald-500" size={21} />
          </div>
          <p className="mt-3 text-3xl font-bold text-[#202C45]">
            {analytics.completedTasks}
          </p>
          <p className="mt-1 text-xs text-slate-400">Successfully finished</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              In progress
            </span>
            <Clock3 className="text-indigo-500" size={21} />
          </div>
          <p className="mt-3 text-3xl font-bold text-[#202C45]">
            {analytics.inProgressTasks}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Currently being worked on
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              Pending tasks
            </span>
            <ListTodo className="text-amber-500" size={21} />
          </div>
          <p className="mt-3 text-3xl font-bold text-[#202C45]">
            {analytics.pendingTasks}
          </p>
          <p className="mt-1 text-xs text-slate-400">Waiting to be started</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              Overdue tasks
            </span>
            <AlertCircle className="text-rose-500" size={21} />
          </div>
          <p className="mt-3 text-3xl font-bold text-[#202C45]">
            {analytics.overdueTasks}
          </p>
          <p className="mt-1 text-xs text-slate-400">Past their due date</p>
        </div>
      </div>

      {/* COMPLETION RATE AND STATUS */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <Target className="text-indigo-600" size={20} />
            <h4 className="font-bold text-[#202C45]">Overall completion</h4>
          </div>

          <div className="mt-7 flex items-center justify-between">
            <div>
              <p className="text-4xl font-bold text-[#202C45]">
                {analytics.completionRate}%
              </p>
              <p className="mt-1 text-sm text-slate-500">Tasks completed</p>
            </div>
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50">
              <TrendingUp className="text-indigo-600" size={30} />
            </div>
          </div>

          <div
            className="mt-6 h-3 overflow-hidden rounded-full bg-slate-100"
            role="progressbar"
            aria-label="Overall task completion"
            aria-valuenow={analytics.completionRate}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-indigo-600 transition-all duration-700"
              style={{ width: `${analytics.completionRate}%` }}
            />
          </div>

          <p className="mt-3 text-xs text-slate-400">
            {analytics.completedTasks} of {analytics.totalTasks} tasks completed
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h4 className="font-bold text-[#202C45]">Task distribution</h4>
          <p className="mt-1 text-sm text-slate-500">
            Breakdown by current status.
          </p>

          <div className="mt-6 flex h-4 overflow-hidden rounded-full bg-slate-100">
            {statusItems.map((item) => (
              <div
                key={item.label}
                className={`${item.color} transition-all duration-500`}
                style={{
                  width:
                    analytics.totalTasks === 0
                      ? "0%"
                      : `${(item.count / analytics.totalTasks) * 100}%`,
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
                  <span className="text-sm text-slate-600">{item.label}</span>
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
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-center gap-2">
          <AlertCircle className="text-indigo-600" size={20} />
          <h4 className="font-bold text-[#202C45]">Tasks by priority</h4>
        </div>

        <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
          {priorityItems.map((item) => (
            <div key={item.label}>
              <div className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full ${item.color}`} />
                <span className="text-sm text-slate-500">{item.label}</span>
              </div>
              <p className="mt-2 text-2xl font-bold text-[#202C45]">
                {item.count}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* PROJECT PROGRESS */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex items-center gap-2">
          <FolderKanban className="text-indigo-600" size={20} />
          <div>
            <h4 className="font-bold text-[#202C45]">Project progress</h4>
            <p className="mt-1 text-xs text-slate-500">
              Completion rate for each project.
            </p>
          </div>
        </div>

        {analytics.projectProgress.length === 0 ? (
          <p className="py-5 text-center text-sm text-slate-400">
            No projects to display yet.
          </p>
        ) : (
          <div className="space-y-6">
            {analytics.projectProgress.map((project) => (
              <div key={project.id}>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-700">
                      {project.name}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {project.completedTasks} of {project.totalTasks} tasks
                      completed
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-bold text-indigo-600">
                    {project.completionRate}%
                  </span>
                </div>

                <div
                  className="h-2.5 overflow-hidden rounded-full bg-slate-100"
                  role="progressbar"
                  aria-label={`${project.name} completion`}
                  aria-valuenow={project.completionRate}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full rounded-full bg-indigo-500 transition-all duration-700"
                    style={{
                      width: `${project.completionRate}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
