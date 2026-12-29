
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock3,
  ListTodo,
  MessageSquare,
  RefreshCw,
} from "lucide-react";

type DashboardTask = {
  id: string;
  title: string;
  status: "TODO" | "IN_PROGRESS" | "DONE";
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  dueDate: string | null;
  project: {
    id: string;
    name: string;
  };
};

type Activity = {
  id: string;
  action: string;
  details: unknown;
  createdAt: string;
  user: {
    id: string;
    name: string;
  } | null;
  task: {
    id: string;
    title: string;
    project: {
      id: string;
      name: string;
    };
  };
};

type Overview = {
  myTasks: DashboardTask[];
  upcomingTasks: DashboardTask[];
  overdueTasks: DashboardTask[];
  recentActivities: Activity[];
};

const priorityStyles: Record<string, string> = {
  LOW: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
  MEDIUM: "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
  HIGH: "bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300",
  URGENT: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
};

const statusLabels: Record<string, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  DONE: "Completed",
};

function formatDate(date: string | null) {
  if (!date) return "No due date";

  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(date));
}

function formatRelativeDate(date: string) {
  const value = new Date(date);
  const now = new Date();
  const diff = now.getTime() - value.getTime();

  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;

  return formatDate(date);
}

function formatAction(action: string) {
  return action
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function TaskList({
  tasks,
  emptyMessage,
  overdue = false,
}: {
  tasks: DashboardTask[];
  emptyMessage: string;
  overdue?: boolean;
}) {
  if (tasks.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-9 text-center">
        <CheckCircle2 size={27} className="text-emerald-500" />
        <p className="mt-3 text-sm font-semibold text-slate-600 dark:text-slate-300">
          {emptyMessage}
        </p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-slate-100 dark:divide-slate-700">
      {tasks.map((task) => (
        <Link
          key={task.id}
          href={`/projects/${task.project.id}`}
          className="flex items-center justify-between gap-3 py-4 transition hover:bg-slate-50 dark:hover:bg-slate-800/70"
        >
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-700 dark:text-slate-100">
              {task.title}
            </p>

            <p className="mt-1 truncate text-xs text-slate-400 dark:text-slate-500">
              {task.project.name}
            </p>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-2 py-1 text-[10px] font-semibold ${
                  priorityStyles[task.priority]
                }`}
              >
                {task.priority}
              </span>

              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                {statusLabels[task.status]}
              </span>
            </div>
          </div>

          <div
            className={`shrink-0 text-right ${
              overdue
                ? "text-rose-600 dark:text-rose-400"
                : "text-slate-400 dark:text-slate-500"
            }`}
          >
            <p className="flex items-center justify-end gap-1 text-xs font-semibold">
              <CalendarClock size={13} />
              {formatDate(task.dueDate)}
            </p>
            <ArrowRight
              size={15}
              className="ml-auto mt-3 text-slate-300 dark:text-slate-600"
            />
          </div>
        </Link>
      ))}
    </div>
  );
}

export default function DashboardOverview() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function fetchOverview() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/dashboard/overview", {
        credentials: "include",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Could not load your dashboard overview.",
        );
      }

      setOverview(result.overview);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load your dashboard overview.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchOverview();
  }, []);

  if (loading) {
    return (
      <section className="mb-10 grid grid-cols-1 gap-5 lg:grid-cols-2">
        {[1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
          />
        ))}
      </section>
    );
  }

  if (error || !overview) {
    return (
      <section className="mb-10 rounded-2xl border border-red-200 bg-red-50 p-5 dark:border-red-900 dark:bg-red-950/40">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <p className="flex items-center gap-2 text-sm text-red-700 dark:text-red-300">
            <AlertCircle size={18} />
            {error || "Dashboard overview is unavailable."}
          </p>

          <button
            onClick={fetchOverview}
            className="flex items-center gap-2 self-start rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-900/40"
          >
            <RefreshCw size={14} />
            Try again
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="mb-10 space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
          Your daily workflow
        </p>
        <h3 className="mt-2 text-xl font-bold text-[#202C45] dark:text-slate-100">
          Your work at a glance
        </h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Stay on top of your assignments, deadlines, and team activity.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* MY TASKS */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
                <ListTodo size={20} />
              </div>
              <div>
                <h4 className="font-bold text-[#202C45] dark:text-slate-100">
                  My tasks
                </h4>
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  Your active assignments
                </p>
              </div>
            </div>

            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
              {overview.myTasks.length}
            </span>
          </div>

          <TaskList
            tasks={overview.myTasks}
            emptyMessage="You're all caught up!"
          />
        </div>

        {/* UPCOMING DEADLINES */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950 dark:text-sky-300">
                <Clock3 size={20} />
              </div>
              <div>
                <h4 className="font-bold text-[#202C45] dark:text-slate-100">
                  Upcoming deadlines
                </h4>
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  Due within the next 7 days
                </p>
              </div>
            </div>

            <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-sky-600 dark:bg-sky-950 dark:text-sky-300">
              {overview.upcomingTasks.length}
            </span>
          </div>

          <TaskList
            tasks={overview.upcomingTasks}
            emptyMessage="No upcoming deadlines."
          />
        </div>

        {/* OVERDUE TASKS */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-300">
                <AlertCircle size={20} />
              </div>
              <div>
                <h4 className="font-bold text-[#202C45] dark:text-slate-100">
                  Overdue tasks
                </h4>
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  Your assignments past their deadlines
                </p>
              </div>
            </div>

            <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-600 dark:bg-rose-950 dark:text-rose-300">
              {overview.overdueTasks.length}
            </span>
          </div>

          <TaskList
            tasks={overview.overdueTasks}
            emptyMessage="No overdue tasks. Great work!"
            overdue
          />
        </div>

        {/* RECENT ACTIVITY */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-6">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950 dark:text-violet-300">
              <MessageSquare size={20} />
            </div>
            <div>
              <h4 className="font-bold text-[#202C45] dark:text-slate-100">
                Recent activity
              </h4>
              <p className="text-xs text-slate-400 dark:text-slate-500">
                Latest updates across your projects
              </p>
            </div>
          </div>

          {overview.recentActivities.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-9 text-center">
              <CheckCircle2
                size={27}
                className="text-slate-300 dark:text-slate-600"
              />
              <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                No recent activity yet.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {overview.recentActivities.map((activity) => (
                <Link
                  key={activity.id}
                  href={`/projects/${activity.task.project.id}`}
                  className="flex items-start gap-3 rounded-lg transition hover:bg-slate-50 dark:hover:bg-slate-800/70"
                >
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
                    <ActivityIcon action={activity.action} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {activity.user?.name || "A team member"}
                      </span>{" "}
                      {formatAction(activity.action).toLowerCase()}
                    </p>

                    <p className="mt-1 truncate text-xs font-medium text-indigo-600 dark:text-indigo-400">
                      {activity.task.title}
                    </p>

                    <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                      {activity.task.project.name} ·{" "}
                      {formatRelativeDate(activity.createdAt)}
                    </p>
                  </div>

                  <ArrowRight
                    size={15}
                    className="mt-2 shrink-0 text-slate-300 dark:text-slate-600"
                  />
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function ActivityIcon({ action }: { action: string }) {
  if (action.includes("CREATED")) {
    return <ListTodo size={16} />;
  }

  if (action.includes("COMMENT")) {
    return <MessageSquare size={16} />;
  }

  if (action.includes("COMPLETED") || action.includes("STATUS")) {
    return <CheckCircle2 size={16} />;
  }

  return <Clock3 size={16} />;
}
