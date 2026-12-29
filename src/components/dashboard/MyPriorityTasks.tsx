
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Filter,
  Flag,
  RefreshCw,
  Search,
} from "lucide-react";

type Priority = "URGENT" | "HIGH" | "MEDIUM" | "LOW";
type PriorityFilter = "ALL" | Priority;
type TaskStatus = "TODO" | "IN_PROGRESS" | "DONE";

type Task = {
  id: string;
  title: string;
  status: TaskStatus;
  priority: Priority;
  dueDate: string | null;
  project: {
    id: string;
    name: string;
  };
};

const priorityConfig: Record<
  Priority,
  {
    label: string;
    color: string;
    background: string;
    dot: string;
  }
> = {
  URGENT: {
    label: "Urgent",
    color: "text-red-600 dark:text-red-400",
    background: "bg-red-50 dark:bg-red-500/15",
    dot: "bg-red-500",
  },
  HIGH: {
    label: "High",
    color: "text-orange-600 dark:text-orange-400",
    background: "bg-orange-50 dark:bg-orange-500/15",
    dot: "bg-orange-500",
  },
  MEDIUM: {
    label: "Medium",
    color: "text-amber-600 dark:text-amber-400",
    background: "bg-amber-50 dark:bg-amber-500/15",
    dot: "bg-amber-500",
  },
  LOW: {
    label: "Low",
    color: "text-emerald-600 dark:text-emerald-400",
    background: "bg-emerald-50 dark:bg-emerald-500/15",
    dot: "bg-emerald-500",
  },
};

const statusConfig: Record<
  TaskStatus,
  { label: string; color: string; background: string }
> = {
  TODO: {
    label: "To Do",
    color: "text-slate-600 dark:text-slate-300",
    background: "bg-slate-100 dark:bg-slate-700",
  },
  IN_PROGRESS: {
    label: "In Progress",
    color: "text-blue-600 dark:text-blue-400",
    background: "bg-blue-50 dark:bg-blue-500/15",
  },
  DONE: {
    label: "Done",
    color: "text-emerald-600 dark:text-emerald-400",
    background: "bg-emerald-50 dark:bg-emerald-500/15",
  },
};

const priorityOrder: Priority[] = ["URGENT", "HIGH", "MEDIUM", "LOW"];

function parseLocalDate(date: string) {
  const [year, month, day] = date.slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day);
}

function getDueDateInfo(date: string | null) {
  if (!date) {
    return {
      label: "No due date",
      color: "text-slate-400 dark:text-slate-500",
      icon: ClipboardList,
    };
  }

  const dueDate = parseLocalDate(date);
  const today = new Date();

  today.setHours(0, 0, 0, 0);

  const difference = dueDate.getTime() - today.getTime();
  const days = Math.round(difference / (1000 * 60 * 60 * 24));

  if (days < 0) {
    const overdueDays = Math.abs(days);

    return {
      label: `${overdueDays} day${overdueDays === 1 ? "" : "s"} overdue`,
      color: "text-red-600 dark:text-red-400",
      icon: AlertCircle,
    };
  }

  if (days === 0) {
    return {
      label: "Due today",
      color: "text-orange-600 dark:text-orange-400",
      icon: Clock3,
    };
  }

  if (days === 1) {
    return {
      label: "Due tomorrow",
      color: "text-amber-600 dark:text-amber-400",
      icon: CalendarDays,
    };
  }

  return {
    label: `Due ${dueDate.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    })}`,
    color: "text-slate-500 dark:text-slate-400",
    icon: CalendarDays,
  };
}

function isOverdue(date: string | null) {
  if (!date) return false;

  const dueDate = parseLocalDate(date);
  const today = new Date();

  today.setHours(0, 0, 0, 0);

  return dueDate < today;
}

export default function MyPriorityTasks() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>("ALL");

  const fetchTasks = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await fetch("/api/dashboard/overview", {
        credentials: "include",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || data.message || "Failed to load priority tasks.",
        );
      }

      const fetchedTasks = Array.isArray(data.overview?.myTasks)
        ? data.overview.myTasks
        : [];

      setTasks(fetchedTasks);
    } catch (err) {
      console.error("Priority tasks error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load your priority tasks.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  // Only show unfinished tasks.
  const unfinishedTasks = useMemo(
    () => tasks.filter((task) => task.status !== "DONE"),
    [tasks],
  );

  const urgentCount = unfinishedTasks.filter(
    (task) => task.priority === "URGENT",
  ).length;

  const highCount = unfinishedTasks.filter(
    (task) => task.priority === "HIGH",
  ).length;

  const overdueCount = unfinishedTasks.filter((task) =>
    isOverdue(task.dueDate),
  ).length;

  const filteredTasks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return unfinishedTasks.filter((task) => {
      const matchesSearch =
        !query ||
        task.title.toLowerCase().includes(query) ||
        task.project.name.toLowerCase().includes(query);

      const matchesPriority =
        priorityFilter === "ALL" || task.priority === priorityFilter;

      return matchesSearch && matchesPriority;
    });
  }, [unfinishedTasks, searchQuery, priorityFilter]);

  const groupedTasks = priorityOrder
    .filter(
      (priority) => priorityFilter === "ALL" || priorityFilter === priority,
    )
    .map((priority) => ({
      priority,
      tasks: filteredTasks.filter((task) => task.priority === priority),
    }));

  return (
    <section className="rounded-2xl border border-[#E8EAF0] bg-white p-5 shadow-sm transition-colors dark:border-slate-700 dark:bg-slate-900 sm:p-6">
      {/* HEADER */}
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EEF1F8] dark:bg-slate-700">
              <Flag size={18} className="text-[#385F71] dark:text-indigo-400" />
            </div>

            <h2 className="text-lg font-bold text-[#202C45] dark:text-slate-100">
              My Priority Tasks
            </h2>
          </div>

          <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
            Focus on your most important unfinished tasks.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-full bg-[#F3F5F9] px-3 py-1.5 text-xs font-semibold text-[#385F71] dark:bg-slate-700 dark:text-slate-300">
            {unfinishedTasks.length} tasks
          </span>

          <button
            type="button"
            onClick={() => fetchTasks(true)}
            disabled={loading || refreshing}
            title="Refresh tasks"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-50 hover:text-[#385F71] disabled:opacity-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-indigo-400"
          >
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-20 animate-pulse rounded-xl bg-gray-100 dark:bg-slate-800"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl bg-red-50 px-4 py-6 text-center dark:bg-red-950/30">
          <AlertCircle
            size={26}
            className="mx-auto mb-2 text-red-500 dark:text-red-400"
          />

          <p className="text-sm text-red-600 dark:text-red-300">{error}</p>

          <button
            type="button"
            onClick={() => fetchTasks()}
            className="mt-3 text-sm font-semibold text-red-700 hover:underline dark:text-red-400"
          >
            Try again
          </button>
        </div>
      ) : unfinishedTasks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-200 px-4 py-10 text-center dark:border-slate-700">
          <CheckCircle2 size={32} className="mx-auto mb-3 text-emerald-500" />

          <p className="font-semibold text-[#202C45] dark:text-slate-100">
            You're all caught up!
          </p>

          <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
            You don't have any unfinished assigned tasks.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* PRIORITY SUMMARY */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-red-100 bg-red-50/60 p-4 dark:border-red-900/40 dark:bg-red-950/25">
              <p className="text-xs font-medium text-red-600 dark:text-red-400">
                Urgent tasks
              </p>
              <p className="mt-2 text-2xl font-bold text-red-700 dark:text-red-300">
                {urgentCount}
              </p>
            </div>

            <div className="rounded-xl border border-orange-100 bg-orange-50/60 p-4 dark:border-orange-900/40 dark:bg-orange-950/25">
              <p className="text-xs font-medium text-orange-600 dark:text-orange-400">
                High priority
              </p>
              <p className="mt-2 text-2xl font-bold text-orange-700 dark:text-orange-300">
                {highCount}
              </p>
            </div>

            <div className="rounded-xl border border-rose-100 bg-rose-50/60 p-4 dark:border-rose-900/40 dark:bg-rose-950/25">
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                Overdue tasks
              </p>
              <p className="mt-2 text-2xl font-bold text-rose-700 dark:text-rose-300">
                {overdueCount}
              </p>
            </div>
          </div>

          {/* SEARCH AND FILTER */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="relative">
              <Search
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tasks or projects..."
                className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>

            <div className="relative">
              <Filter
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <select
                value={priorityFilter}
                onChange={(e) =>
                  setPriorityFilter(e.target.value as PriorityFilter)
                }
                className="w-full appearance-none rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-600 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                <option value="ALL">All priorities</option>
                <option value="URGENT">Urgent</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </select>
            </div>
          </div>

          {/* TASK GROUPS */}
          {filteredTasks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center dark:border-slate-700">
              <Search
                size={25}
                className="mx-auto mb-2 text-slate-400 dark:text-slate-500"
              />

              <p className="font-semibold text-[#202C45] dark:text-slate-100">
                No matching tasks
              </p>

              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Try another search or priority filter.
              </p>

              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setPriorityFilter("ALL");
                }}
                className="mt-3 text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {groupedTasks.map(({ priority, tasks: priorityTasks }) => {
                if (priorityTasks.length === 0) return null;

                const config = priorityConfig[priority];

                return (
                  <div key={priority}>
                    <div className="mb-3 flex items-center gap-2">
                      <span className={`h-2 w-2 rounded-full ${config.dot}`} />

                      <h3 className={`text-sm font-bold ${config.color}`}>
                        {config.label}
                      </h3>

                      <span className="text-xs text-gray-400 dark:text-slate-500">
                        ({priorityTasks.length})
                      </span>
                    </div>

                    <div className="space-y-2">
                      {priorityTasks.map((task) => {
                        const dueInfo = getDueDateInfo(task.dueDate);
                        const DueIcon = dueInfo.icon;
                        const status = statusConfig[task.status];

                        return (
                          <Link
                            key={task.id}
                            href={`/projects/${task.project.id}`}
                            className="group block rounded-xl border border-gray-100 bg-[#FCFCFD] p-4 transition-all hover:border-[#C8D2E2] hover:bg-white hover:shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:hover:border-slate-600 dark:hover:bg-slate-800/70"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold text-[#202C45] dark:text-slate-100">
                                  {task.title}
                                </p>

                                <p className="mt-1 truncate text-xs text-gray-500 dark:text-slate-400">
                                  {task.project.name}
                                </p>
                              </div>

                              <span
                                className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold ${config.background} ${config.color}`}
                              >
                                {config.label}
                              </span>
                            </div>

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                              <div className="flex flex-wrap items-center gap-3">
                                <div
                                  className={`flex items-center gap-1.5 text-xs font-medium ${dueInfo.color}`}
                                >
                                  <DueIcon size={14} />
                                  {dueInfo.label}
                                </div>

                                <span
                                  className={`rounded-md px-2 py-1 text-[11px] font-semibold ${status.background} ${status.color}`}
                                >
                                  {status.label}
                                </span>
                              </div>

                              <ArrowRight
                                size={17}
                                className="shrink-0 text-gray-400 transition-transform group-hover:translate-x-1 group-hover:text-[#385F71] dark:text-slate-500 dark:group-hover:text-indigo-400"
                              />
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
