"use client";

import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { useWebSocket } from "@/components/providers/WebSocketProvider";
import Link from "next/link";
import {
  ArrowUpRight,
  Clock3,
  FolderKanban,
  ListTodo,
  Users,
  RefreshCw,
  Search,
  X,
  AlertCircle,
  FolderOpen,
} from "lucide-react";

type RecentProject = {
  id: string;
  name: string;
  description: string | null;
  lastVisitedAt: string;
  owner: {
    id: string;
    name: string;
  };
  _count: {
    tasks: number;
    members: number;
  };
};

function getRelativeTime(dateString: string, now: number) {
  const date = new Date(dateString);

  if (Number.isNaN(date.getTime())) return "Unknown date";

  const diff = Math.max(0, now - date.getTime());

  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;

  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getProjectInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

export default function RecentlyOpenedProjects() {
  const [projects, setProjects] = useState<RecentProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const { lastEvent, joinProject, leaveProject } = useWebSocket();
  const joinedProjectIds = useRef(new Set<string>());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => {
      setNow(Date.now());
    }, 60000);

    return () => clearInterval(interval);
  }, []);

  const fetchRecentProjects = useCallback(async (refresh = false) => {
    try {
      if (refresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await fetch("/api/dashboard/recent-projects", {
        credentials: "include",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Failed to load recently opened projects.",
        );
      }

      setProjects(Array.isArray(data.projects) ? data.projects : []);
    } catch (err) {
      console.error("Recent projects error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load your recently opened projects.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function joinProjectRooms() {
      try {
        const response = await fetch("/api/projects", {
          credentials: "include",
          cache: "no-store",
        });

        if (!response.ok) return;

        const data = await response.json();

        if (cancelled || !Array.isArray(data.projects)) return;

        data.projects.forEach((project: { id: string }) => {
          if (!joinedProjectIds.current.has(project.id)) {
            joinProject(project.id);
            joinedProjectIds.current.add(project.id);
          }
        });
      } catch (error) {
        console.error("Failed to join project rooms:", error);
      }
    }

    joinProjectRooms();

    return () => {
      cancelled = true;

      joinedProjectIds.current.forEach((projectId) => {
        leaveProject(projectId);
      });

      joinedProjectIds.current.clear();
    };
  }, [joinProject, leaveProject]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        fetchRecentProjects(true);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchRecentProjects]);

  useEffect(() => {
    if (!lastEvent) return;

    const refreshEvents = [
      "PROJECT_CREATED",
      "PROJECT_UPDATED",
      "PROJECT_DELETED",
      "MEMBER_ADDED",
      "MEMBER_REMOVED",
      "TASK_CREATED",
      "TASK_UPDATED",
      "TASK_MOVED",
      "TASK_DELETED",
    ];

    if (!refreshEvents.includes(lastEvent.type)) return;

    fetchRecentProjects(true);
  }, [lastEvent, fetchRecentProjects]);

  useEffect(() => {
    fetchRecentProjects();
  }, [fetchRecentProjects]);

  const filteredProjects = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return projects;

    return projects.filter((project) => {
      return (
        project.name.toLowerCase().includes(query) ||
        project.description?.toLowerCase().includes(query) ||
        project.owner?.name?.toLowerCase().includes(query)
      );
    });
  }, [projects, search]);

  return (
    <section className="rounded-2xl border border-[#E8EAF0] bg-white p-5 shadow-sm transition-colors dark:border-slate-700 dark:bg-slate-800 sm:p-6">
      {/* HEADER */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EEF1F8] dark:bg-slate-700">
              <Clock3
                size={18}
                className="text-[#385F71] dark:text-indigo-400"
              />
            </div>

            <h2 className="text-lg font-bold text-[#202C45] dark:text-slate-100">
              Recently Opened
            </h2>
          </div>

          <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
            Quickly continue where you left off.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!loading && !error && projects.length > 0 && (
            <span className="rounded-full bg-[#F3F5F9] px-3 py-1.5 text-xs font-semibold text-[#385F71] dark:bg-slate-700 dark:text-slate-300">
              {projects.length} {projects.length === 1 ? "project" : "projects"}
            </span>
          )}

          <button
            onClick={() => fetchRecentProjects(true)}
            disabled={loading || refreshing}
            title="Refresh projects"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-gray-200 text-gray-500 transition hover:border-[#C8D2E2] hover:bg-[#F3F5F9] hover:text-[#385F71] disabled:opacity-50 dark:border-slate-600 dark:text-slate-400 dark:hover:border-slate-500 dark:hover:bg-slate-700 dark:hover:text-indigo-400"
          >
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {/* SEARCH */}
      {!loading && !error && projects.length > 0 && (
        <div className="mb-5">
          <div className="relative">
            <Search
              size={17}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-slate-500"
            />

            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search recently opened projects..."
              className="h-11 w-full rounded-xl border border-gray-200 bg-[#FCFCFD] pl-10 pr-10 text-sm text-[#202C45] outline-none transition placeholder:text-gray-400 focus:border-[#385F71] focus:ring-2 focus:ring-[#385F71]/10 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-indigo-500 dark:focus:ring-indigo-500/20"
            />

            {search && (
              <button
                onClick={() => setSearch("")}
                title="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 dark:text-slate-500 dark:hover:text-slate-200"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* LOADING */}
      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-44 animate-pulse rounded-xl bg-gray-100 dark:bg-slate-700"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-7 text-center dark:border-red-900 dark:bg-red-950/30">
          <AlertCircle
            size={25}
            className="mx-auto mb-3 text-red-500 dark:text-red-400"
          />

          <p className="text-sm font-semibold text-red-700 dark:text-red-300">
            Unable to load recent projects
          </p>

          <p className="mt-1 text-sm text-red-600 dark:text-red-400">{error}</p>

          <button
            onClick={() => fetchRecentProjects()}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-red-700 shadow-sm transition hover:bg-red-100 dark:bg-slate-800 dark:text-red-300 dark:hover:bg-slate-700"
          >
            <RefreshCw size={14} />
            Try again
          </button>
        </div>
      ) : projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-200 px-4 py-12 text-center dark:border-slate-700">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF1F8] dark:bg-slate-700">
            <FolderOpen
              size={24}
              className="text-[#385F71] dark:text-indigo-400"
            />
          </div>

          <p className="font-semibold text-[#202C45] dark:text-slate-100">
            No recently opened projects
          </p>

          <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
            Open a project and it will appear here.
          </p>

          <Link
            href="/my-projects"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#202C45] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#303f60] dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            <FolderKanban size={15} />
            Browse projects
          </Link>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-200 px-4 py-10 text-center dark:border-slate-700">
          <Search
            size={25}
            className="mx-auto mb-3 text-gray-300 dark:text-slate-600"
          />

          <p className="font-semibold text-[#202C45] dark:text-slate-100">
            No projects found
          </p>

          <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
            Try searching with a different name.
          </p>

          <button
            onClick={() => setSearch("")}
            className="mt-3 text-sm font-semibold text-[#385F71] hover:underline dark:text-indigo-400"
          >
            Clear search
          </button>
        </div>
      ) : (
        <>
          {/* PROJECT CARDS */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredProjects.map((project) => {
              const taskCount = project._count?.tasks ?? 0;
              const memberCount = project._count?.members ?? 0;

              return (
                <Link
                  key={project.id}
                  href={`/projects/${project.id}`}
                  className="group flex min-h-[205px] flex-col rounded-xl border border-gray-100 bg-[#FCFCFD] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#C8D2E2] hover:bg-white hover:shadow-md dark:border-slate-700 dark:bg-slate-800/60 dark:hover:border-indigo-500 dark:hover:bg-slate-700/60"
                >
                  {/* CARD HEADER */}
                  <div className="mb-4 flex items-start justify-between gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EEF1F8] text-sm font-bold text-[#385F71] transition-colors group-hover:bg-[#202C45] group-hover:text-white dark:bg-slate-700 dark:text-indigo-400 dark:group-hover:bg-indigo-600">
                      {getProjectInitials(project.name)}
                    </div>

                    <ArrowUpRight
                      size={18}
                      className="text-gray-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#385F71] dark:text-slate-500 dark:group-hover:text-indigo-400"
                    />
                  </div>

                  {/* PROJECT INFORMATION */}
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-bold text-[#202C45] transition group-hover:text-[#385F71] dark:text-slate-100 dark:group-hover:text-indigo-400">
                      {project.name}
                    </h3>

                    <p className="mt-1 line-clamp-2 min-h-10 text-sm leading-5 text-gray-500 dark:text-slate-400">
                      {project.description?.trim() ||
                        "No description provided."}
                    </p>
                  </div>

                  {/* PROJECT STATS */}
                  <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-gray-100 pt-3 dark:border-slate-700">
                    <span className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-slate-400">
                      <ListTodo size={14} />
                      {taskCount} {taskCount === 1 ? "task" : "tasks"}
                    </span>

                    <span className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-slate-400">
                      <Users size={14} />
                      {memberCount} {memberCount === 1 ? "member" : "members"}
                    </span>
                  </div>

                  {/* LAST VISITED */}
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-medium text-[#8F754F] dark:text-amber-400">
                      <Clock3 size={13} />
                      {getRelativeTime(project.lastVisitedAt, now)}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>

          {/* FOOTER */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4 dark:border-slate-700">
            <p className="text-xs text-gray-400 dark:text-slate-500">
              Showing {filteredProjects.length} of {projects.length} projects
            </p>

            <Link
              href="/my-projects"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#385F71] transition hover:text-[#202C45] dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              View all projects
              <ArrowUpRight size={15} />
            </Link>
          </div>
        </>
      )}
    </section>
  );
}
