"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useWebSocket } from "@/components/providers/WebSocketProvider";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Filter,
  MessageCircle,
  Paperclip,
  Pencil,
  PlusCircle,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";

type ActivityItem = {
  id: string;
  action: string;
  details: unknown;
  createdAt: string;
  user: {
    id: string;
    name: string | null;
  };
  task: {
    id: string;
    title: string;
    project: {
      id: string;
      name: string;
    };
  } | null;
};

type ActivityFilter = "ALL" | "TASKS" | "COMMENTS" | "UPDATES";
type SortOrder = "NEWEST" | "OLDEST";

const filters: { value: ActivityFilter; label: string }[] = [
  { value: "ALL", label: "All activity" },
  { value: "TASKS", label: "Tasks" },
  { value: "COMMENTS", label: "Comments" },
  { value: "UPDATES", label: "Updates" },
];

function getActivityInfo(action: string) {
  switch (action) {
    case "CREATED":
    case "TASK_CREATED":
      return {
        label: "created a task",
        category: "TASKS" as ActivityFilter,
        icon: PlusCircle,
        color:
          "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300",
      };

    case "STATUS_CHANGED":
      return {
        label: "changed a task's status",
        category: "UPDATES" as ActivityFilter,
        icon: CheckCircle2,
        color:
          "bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300",
      };

    case "COMMENTED":
    case "COMMENT_ADDED":
      return {
        label: "commented on a task",
        category: "COMMENTS" as ActivityFilter,
        icon: MessageCircle,
        color:
          "bg-purple-50 text-purple-600 dark:bg-purple-950/60 dark:text-purple-300",
      };

    case "ASSIGNED":
    case "TASK_ASSIGNED":
      return {
        label: "assigned a task",
        category: "UPDATES" as ActivityFilter,
        icon: UserPlus,
        color:
          "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300",
      };

    case "UPDATED":
    case "TASK_UPDATED":
      return {
        label: "updated a task",
        category: "UPDATES" as ActivityFilter,
        icon: Pencil,
        color:
          "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300",
      };

    case "LABEL_ADDED":
      return {
        label: "added a label to a task",
        category: "UPDATES" as ActivityFilter,
        icon: Tag,
        color:
          "bg-pink-50 text-pink-600 dark:bg-pink-950/60 dark:text-pink-300",
      };

    case "LABEL_REMOVED":
      return {
        label: "removed a label from a task",
        category: "UPDATES" as ActivityFilter,
        icon: Tag,
        color:
          "bg-pink-50 text-pink-600 dark:bg-pink-950/60 dark:text-pink-300",
      };

    case "ATTACHMENT_ADDED":
      return {
        label: "attached a file to a task",
        category: "UPDATES" as ActivityFilter,
        icon: Paperclip,
        color:
          "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
      };

    case "ATTACHMENT_REMOVED":
      return {
        label: "removed an attachment from a task",
        category: "UPDATES" as ActivityFilter,
        icon: Paperclip,
        color:
          "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
      };

    case "DELETED":
    case "TASK_DELETED":
      return {
        label: "deleted a task",
        category: "TASKS" as ActivityFilter,
        icon: Trash2,
        color: "bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-300",
      };

    default:
      return {
        label: "performed an activity",
        category: "UPDATES" as ActivityFilter,
        icon: Activity,
        color:
          "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
      };
  }
}

function getActivityDetails(action: string, details: unknown) {
  if (!details || typeof details !== "object") return null;

  const data = details as Record<string, unknown>;

  if (action === "STATUS_CHANGED") {
    const from = data.from;
    const to = data.to;

    if (typeof from === "string" && typeof to === "string") {
      const labels: Record<string, string> = {
        TODO: "To Do",
        IN_PROGRESS: "In Progress",
        DONE: "Done",
      };

      return `${labels[from] ?? from} → ${labels[to] ?? to}`;
    }
  }

  if (typeof data.name === "string") return data.name;
  if (typeof data.labelName === "string") return data.labelName;
  if (typeof data.fileName === "string") return data.fileName;

  if (typeof data.assigneeName === "string") {
    return `Assigned to ${data.assigneeName}`;
  }

  if (typeof data.description === "string") {
    return data.description;
  }

  return null;
}

function formatRelativeDate(date: string) {
  const timestamp = new Date(date).getTime();

  if (Number.isNaN(timestamp)) return "Unknown date";

  const difference = Math.max(0, Date.now() - timestamp);
  const minutes = Math.floor(difference / 60000);

  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);

  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);

  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;

  return new Date(date).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getDateGroup(date: string) {
  const activityDate = new Date(date);

  if (Number.isNaN(activityDate.getTime())) return "Earlier";

  const today = new Date();
  const yesterday = new Date();

  today.setHours(0, 0, 0, 0);
  yesterday.setDate(yesterday.getDate() - 1);
  yesterday.setHours(0, 0, 0, 0);

  const activityDay = new Date(activityDate);
  activityDay.setHours(0, 0, 0, 0);

  if (activityDay.getTime() === today.getTime()) return "Today";
  if (activityDay.getTime() === yesterday.getTime()) return "Yesterday";

  const difference = today.getTime() - activityDay.getTime();

  if (difference < 7 * 24 * 60 * 60 * 1000 && difference > 0) {
    return "This week";
  }

  return "Earlier";
}

function getFullDate(date: string) {
  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return "Unknown date";

  return parsed.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function RecentActivity() {
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const { lastEvent, joinProject, leaveProject } = useWebSocket();

  const [activeFilter, setActiveFilter] = useState<ActivityFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortOrder, setSortOrder] = useState<SortOrder>("NEWEST");

  const fetchActivities = useCallback(async (isRefresh = false) => {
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

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || result.message || "Failed to load recent activity.",
        );
      }

      setActivities(
        Array.isArray(result.overview?.recentActivities)
          ? result.overview.recentActivities
          : [],
      );
    } catch (err) {
      console.error("Recent activity error:", err);

      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Join all project rooms to receive activity updates.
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

        const projects = Array.isArray(result.projects) ? result.projects : [];

        joinedProjectIds = projects
          .map((project: { id: string }) => project.id)
          .filter((id: string) => typeof id === "string");

        joinedProjectIds.forEach((projectId) => {
          joinProject(projectId);
        });
      } catch (error) {
        console.error("Failed to join project activity rooms:", error);
      }
    }

    joinAllProjects();

    return () => {
      mounted = false;

      joinedProjectIds.forEach((projectId) => {
        leaveProject(projectId);
      });
    };
  }, [joinProject, leaveProject]);

  // Refresh activity when something changes in a project.
  useEffect(() => {
    if (!lastEvent) return;

    const activityEvents = [
      "TASK_ACTIVITY_CREATED",
      "TASK_CREATED",
      "TASK_UPDATED",
      "TASK_MOVED",
      "TASK_DELETED",
      "TASK_COMMENT_CREATED",
      "COMMENT_CREATED",
      "COMMENT_ADDED",
    ];

    if (!activityEvents.includes(lastEvent.type)) return;

    fetchActivities(true);
  }, [lastEvent, fetchActivities]);

  useEffect(() => {
    fetchActivities();
  }, [fetchActivities]);

  const counts = useMemo(() => {
    const result: Record<ActivityFilter, number> = {
      ALL: activities.length,
      TASKS: 0,
      COMMENTS: 0,
      UPDATES: 0,
    };

    activities.forEach((item) => {
      const category = getActivityInfo(item.action).category;
      result[category]++;
    });

    return result;
  }, [activities]);

  const filteredActivities = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return activities
      .filter((item) => {
        const info = getActivityInfo(item.action);

        const matchesFilter =
          activeFilter === "ALL" || info.category === activeFilter;

        const matchesSearch =
          !query ||
          item.task?.title?.toLowerCase().includes(query) ||
          item.task?.project?.name?.toLowerCase().includes(query) ||
          item.user?.name?.toLowerCase().includes(query) ||
          info.label.toLowerCase().includes(query);

        return matchesFilter && matchesSearch;
      })
      .sort((a, b) => {
        const dateA = new Date(a.createdAt).getTime();
        const dateB = new Date(b.createdAt).getTime();

        return sortOrder === "NEWEST" ? dateB - dateA : dateA - dateB;
      });
  }, [activities, activeFilter, searchQuery, sortOrder]);

  const groupedActivities = useMemo(() => {
    const groups: Record<string, ActivityItem[]> = {
      Today: [],
      Yesterday: [],
      "This week": [],
      Earlier: [],
    };

    filteredActivities.forEach((item) => {
      const group = getDateGroup(item.createdAt);
      groups[group].push(item);
    });

    return Object.entries(groups).filter(([, items]) => items.length > 0);
  }, [filteredActivities]);

  const clearFilters = () => {
    setActiveFilter("ALL");
    setSearchQuery("");
    setSortOrder("NEWEST");
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors dark:border-slate-700 dark:bg-slate-900 sm:p-6">
      {/* HEADER */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
              <Activity size={20} />
            </div>

            <h2 className="text-lg font-semibold text-[#202C45] dark:text-slate-100">
              Recent Activity
            </h2>
          </div>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Stay updated with what's happening across your projects.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchActivities(true)}
          disabled={refreshing || loading}
          title="Refresh activity"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-50 hover:text-indigo-600 disabled:opacity-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-indigo-300"
        >
          <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
        </button>
      </div>

      {/* FILTERS */}
      {!loading && !error && activities.length > 0 && (
        <div className="mb-6 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
            <div className="relative">
              <Search
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search activities, tasks, projects..."
                className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-10 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
              />

              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  title="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as SortOrder)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-600 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="NEWEST">Newest first</option>
              <option value="OLDEST">Oldest first</option>
            </select>
          </div>

          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
              <Filter size={14} />
              Filter activity
            </div>

            <div className="flex flex-wrap gap-2">
              {filters.map(({ value, label }) => (
                <button
                  type="button"
                  key={value}
                  onClick={() => setActiveFilter(value)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    activeFilter === value
                      ? "bg-[#202C45] text-white shadow-sm dark:bg-indigo-600 dark:text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  }`}
                >
                  {label}
                  <span className="ml-1.5 opacity-70">{counts[value]}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* LOADING */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="h-20 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-100 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/40">
          <div className="flex items-center gap-2 text-sm text-red-700 dark:text-red-300">
            <AlertCircle size={17} />
            {error}
          </div>

          <button
            type="button"
            onClick={() => fetchActivities()}
            className="mt-3 flex items-center gap-2 text-sm font-medium text-red-700 hover:underline dark:text-red-300"
          >
            <RefreshCw size={14} />
            Try again
          </button>
        </div>
      ) : activities.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center dark:border-slate-700">
          <Activity
            className="mx-auto mb-3 text-slate-300 dark:text-slate-600"
            size={30}
          />

          <p className="font-medium text-[#202C45] dark:text-slate-100">
            No activity yet
          </p>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Your project activity will appear here.
          </p>
        </div>
      ) : filteredActivities.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center dark:border-slate-700">
          <Search
            className="mx-auto mb-3 text-slate-300 dark:text-slate-600"
            size={26}
          />

          <p className="font-medium text-[#202C45] dark:text-slate-100">
            No matching activity
          </p>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Try changing your search or filters.
          </p>

          <button
            type="button"
            onClick={clearFilters}
            className="mt-3 text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="space-y-7">
          {groupedActivities.map(([group, items]) => (
            <div key={group}>
              <div className="mb-4 flex items-center gap-2">
                <CalendarDays
                  size={15}
                  className="text-slate-400 dark:text-slate-500"
                />

                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {group}
                </h3>

                <span className="h-px flex-1 bg-slate-100 dark:bg-slate-700" />

                <span className="text-xs text-slate-400 dark:text-slate-500">
                  {items.length} {items.length === 1 ? "event" : "events"}
                </span>
              </div>

              <div className="space-y-2">
                {items.map((item) => {
                  const info = getActivityInfo(item.action);
                  const Icon = info.icon;
                  const detail = getActivityDetails(item.action, item.details);

                  const content = (
                    <div className="flex gap-3 rounded-xl border border-transparent p-3 transition hover:border-slate-100 hover:bg-slate-50 dark:hover:border-slate-700 dark:hover:bg-slate-800/70">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${info.color}`}
                      >
                        <Icon size={18} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                          <span className="font-semibold text-[#202C45] dark:text-slate-100">
                            {item.user?.name || "Someone"}
                          </span>{" "}
                          {info.label}
                          {item.task?.title && (
                            <>
                              {" "}
                              <span className="font-semibold text-[#202C45] dark:text-slate-100">
                                "{item.task.title}"
                              </span>
                            </>
                          )}
                        </p>

                        {detail && (
                          <p className="mt-1 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                            {detail}
                          </p>
                        )}

                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span>{item.task?.project?.name || "Project"}</span>

                          <span
                            className="flex items-center gap-1"
                            title={getFullDate(item.createdAt)}
                          >
                            <Clock3 size={12} />
                            {formatRelativeDate(item.createdAt)}
                          </span>
                        </div>
                      </div>

                      {item.task?.project?.id && (
                        <ArrowUpRight
                          size={17}
                          className="mt-1 shrink-0 text-slate-300 transition group-hover:text-indigo-600 dark:text-slate-600 dark:group-hover:text-indigo-400"
                        />
                      )}
                    </div>
                  );

                  return item.task?.project?.id ? (
                    <Link
                      key={item.id}
                      href={`/projects/${item.task.project.id}`}
                      className="group block"
                    >
                      {content}
                    </Link>
                  ) : (
                    <div key={item.id}>{content}</div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* FOOTER */}
      {!loading && !error && activities.length > 0 && (
        <div className="mt-6 border-t border-slate-100 pt-4 dark:border-slate-700">
          <p className="text-center text-xs text-slate-400 dark:text-slate-500">
            Showing {filteredActivities.length} of {activities.length}{" "}
            activities
          </p>
        </div>
      )}
    </section>
  );
}
