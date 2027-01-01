"use client";

import {
  useEffect,
  useCallback,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import {
  FolderKanban,
  Plus,
  Users,
  ListTodo,
  ArrowRight,
  X,
  AlertCircle,
  Search,
  SlidersHorizontal,
  CalendarDays,
  Crown,
  UserRound,
  ArrowUpDown,
  RefreshCw,
  Pencil,
  Save,
  Trash2,
} from "lucide-react";

import WorkspaceLayout, {
  useWorkspace,
} from "@/components/dashboard/WorkspaceLayout";

import ManageMembersModal from "@/components/projects/ManageMembersModal";
import { useWebSocket } from "@/components/providers/WebSocketProvider";

type Project = {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
  completedTasks: number;
  taskStatusCounts: {
    todo: number;
    inProgress: number;
    done: number;
  };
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

type ProjectFilter = "all" | "owned" | "shared";
type SortOption = "newest" | "oldest" | "name";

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

function getLastUpdated(date: string) {
  const updatedDate = new Date(date);
  const now = new Date();

  const diff = now.getTime() - updatedDate.getTime();

  const minutes = Math.floor(diff / (1000 * 60));
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));

  if (minutes < 1) return "Updated just now";
  if (minutes < 60) return `Updated ${minutes}m ago`;
  if (hours < 24) return `Updated ${hours}h ago`;
  if (days === 1) return "Updated yesterday";
  if (days < 7) return `Updated ${days} days ago`;

  return `Updated ${updatedDate.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  })}`;
}

function MyProjectsContent() {
  const { user } = useWorkspace();
  const { lastEvent } = useWebSocket();

  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [creating, setCreating] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState<ProjectFilter>("all");
  const [sortOption, setSortOption] = useState<SortOption>("newest");
  const [refreshing, setRefreshing] = useState(false);

  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [deletingProject, setDeletingProject] = useState<Project | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [managingProject, setManagingProject] = useState<Project | null>(null);

  const fetchProjects = useCallback(async () => {
    const response = await fetch("/api/projects", {
      credentials: "include",
      cache: "no-store",
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Failed to retrieve projects.");
    }

    setProjects(Array.isArray(result.projects) ? result.projects : []);
  }, []);

  async function handleRefresh() {
    setRefreshing(true);
    setError("");

    try {
      await fetchProjects();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to refresh projects.",
      );
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    async function loadProjects() {
      try {
        await fetchProjects();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not load your projects.",
        );
      } finally {
        setLoading(false);
      }
    }

    loadProjects();

    if (new URLSearchParams(window.location.search).get("create") === "1") {
      setShowCreateForm(true);
      window.history.replaceState({}, "", "/my-projects");
    }
  }, [fetchProjects]);

  useEffect(() => {
    if (!lastEvent) return;

    const projectEvents = [
      "PROJECT_CREATED",
      "PROJECT_UPDATED",
      "PROJECT_DELETED",
      "MEMBER_ADDED",
      "MEMBER_REMOVED",
    ];

    if (!projectEvents.includes(lastEvent.type)) return;

    fetchProjects().catch((err) => {
      setError(
        err instanceof Error ? err.message : "Failed to synchronize projects.",
      );
    });
  }, [lastEvent, fetchProjects]);

  const filteredProjects = useMemo(() => {
    let result = [...projects];

    const query = searchQuery.trim().toLowerCase();

    if (query) {
      result = result.filter(
        (project) =>
          project.name.toLowerCase().includes(query) ||
          (project.description || "").toLowerCase().includes(query),
      );
    }

    if (projectFilter !== "all" && user) {
      result = result.filter((project) => {
        const membership = project.members.find(
          (member) => member.userId === user.id,
        );

        const isOwner = membership?.role === "OWNER";

        return projectFilter === "owned" ? isOwner : !isOwner;
      });
    }

    result.sort((a, b) => {
      if (sortOption === "name") {
        return a.name.localeCompare(b.name);
      }

      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();

      return sortOption === "newest" ? dateB - dateA : dateA - dateB;
    });

    return result;
  }, [projects, searchQuery, projectFilter, sortOption, user]);

  const uniqueMembers = useMemo(() => {
    return new Set(
      projects.flatMap((project) =>
        project.members.map((member) => member.userId),
      ),
    ).size;
  }, [projects]);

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
        throw new Error(result.message || "Failed to create project.");
      }

      setProjectName("");
      setProjectDescription("");
      setShowCreateForm(false);
      setSearchQuery("");
      setProjectFilter("all");

      await fetchProjects();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create project.",
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleUpdateProject(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!editingProject) return;

    setError("");
    setSavingEdit(true);

    try {
      const response = await fetch(`/api/projects/${editingProject.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          name: editName,
          description: editDescription || null,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to update project.");
      }

      setProjects((current) =>
        current.map((project) =>
          project.id === editingProject.id
            ? {
                ...project,
                name: result.project.name,
                description: result.project.description,
                updatedAt: result.project.updatedAt,
              }
            : project,
        ),
      );

      setEditingProject(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update project.",
      );
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteProject() {
    if (!deletingProject) return;

    setIsDeleting(true);
    setError("");

    try {
      const response = await fetch(`/api/projects/${deletingProject.id}`, {
        method: "DELETE",
        credentials: "include",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to delete project.");
      }

      setProjects((prev) =>
        prev.filter((project) => project.id !== deletingProject.id),
      );

      setDeletingProject(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete project.",
      );
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <>
      {/* PAGE INTRO */}
      <section className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-[#202C45] dark:text-slate-100">
            My Projects
          </h2>

          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 sm:text-base">
            Manage your projects, collaborate with your team, and track your
            progress.
          </p>
        </div>

        <button
          onClick={() => setShowCreateForm((current) => !current)}
          className="flex items-center justify-center gap-2 self-start rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700 active:scale-[0.98]"
        >
          {showCreateForm ? <X size={18} /> : <Plus size={18} />}
          {showCreateForm ? "Close form" : "Create project"}
        </button>
      </section>

      {/* ERROR */}
      {error && (
        <div className="mb-6 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400">
          <p className="flex items-center gap-2">
            <AlertCircle size={17} className="shrink-0" />
            {error}
          </p>

          <button
            onClick={() => setError("")}
            aria-label="Dismiss error"
            className="font-bold"
          >
            <X size={17} />
          </button>
        </div>
      )}

      {/* CREATE PROJECT FORM */}
      {showCreateForm && (
        <section className="mb-8 rounded-2xl border border-indigo-100 bg-white p-6 shadow-sm dark:border-indigo-900/50 dark:bg-slate-900 sm:p-8">
          <div className="mb-6">
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              New workspace project
            </p>

            <h3 className="mt-2 text-xl font-bold text-[#202C45] dark:text-slate-100">
              Create a project
            </h3>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Give your project a name and a short description.
            </p>
          </div>

          <form onSubmit={handleCreateProject} className="space-y-5">
            <div>
              <label
                htmlFor="projectName"
                className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300"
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
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
              />
            </div>

            <div>
              <label
                htmlFor="projectDescription"
                className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300"
              >
                Description
                <span className="ml-2 font-normal text-slate-400 dark:text-slate-500">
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
                className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
              />
            </div>

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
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

      {/* PROJECT SUMMARY */}
      <section className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Total projects
            </p>

            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400">
              <FolderKanban size={21} />
            </span>
          </div>

          <p className="mt-3 text-3xl font-bold text-[#202C45] dark:text-slate-100">
            {loading ? "—" : projects.length}
          </p>

          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
            Projects you belong to
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Team members
            </p>

            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
              <Users size={21} />
            </span>
          </div>

          <p className="mt-3 text-3xl font-bold text-[#202C45] dark:text-slate-100">
            {loading ? "—" : uniqueMembers}
          </p>

          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
            Unique people across your projects
          </p>
        </div>
      </section>

      {/* PROJECT LIST */}
      <section>
        <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-xl font-bold text-[#202C45] dark:text-slate-100">
              All projects
            </h3>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Find and manage all the projects you're working on.
            </p>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing || loading}
            className="inline-flex items-center justify-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 shadow-sm transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-800 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-300"
          >
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {/* SEARCH AND FILTERS */}
        <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row">
            <div className="relative flex-1">
              <Search
                size={18}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search projects by name or description..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-11 pr-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
              />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              {/* PROJECT FILTER */}
              <div className="relative w-full sm:w-48">
                <SlidersHorizontal
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <select
                  value={projectFilter}
                  onChange={(e) =>
                    setProjectFilter(e.target.value as ProjectFilter)
                  }
                  className="w-full appearance-none rounded-xl border border-slate-200 bg-white py-3 pl-9 pr-10 text-sm font-medium text-slate-600 outline-none transition focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="all">All projects</option>
                  <option value="owned">Owned by me</option>
                  <option value="shared">Shared with me</option>
                </select>
              </div>

              {/* SORT OPTIONS */}
              <div className="relative w-full sm:w-48">
                <ArrowUpDown
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <select
                  value={sortOption}
                  onChange={(e) => setSortOption(e.target.value as SortOption)}
                  className="w-full appearance-none rounded-xl border border-slate-200 bg-white py-3 pl-9 pr-10 text-sm font-medium text-slate-600 outline-none transition focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                  <option value="name">Name (A–Z)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Showing{" "}
              <span className="font-semibold text-[#202C45] dark:text-slate-100">
                {loading ? "—" : filteredProjects.length}
              </span>{" "}
              of {projects.length} projects
            </p>

            {(searchQuery ||
              projectFilter !== "all" ||
              sortOption !== "newest") && (
              <button
                onClick={() => {
                  setSearchQuery("");
                  setProjectFilter("all");
                  setSortOption("newest");
                }}
                className="text-sm font-semibold text-indigo-600 transition hover:text-indigo-800 dark:text-indigo-400 dark:hover:text-indigo-300"
              >
                Reset filters
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
              />
            ))}
          </div>
        ) : projects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-400">
              <FolderKanban size={30} />
            </div>

            <h3 className="mt-5 text-lg font-bold text-[#202C45] dark:text-slate-100">
              Your workspace starts here
            </h3>

            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500 dark:text-slate-400">
              Create your first project to organize tasks, invite your team, and
              collaborate in one place.
            </p>

            <button
              onClick={() => setShowCreateForm(true)}
              className="mt-6 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700"
            >
              <Plus size={16} className="mr-2 inline" />
              Create your first project
            </button>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              <Search size={28} />
            </div>

            <h3 className="mt-5 text-lg font-bold text-[#202C45] dark:text-slate-100">
              No matching projects
            </h3>

            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500 dark:text-slate-400">
              We couldn't find any projects matching your search or selected
              filters. Try changing your search criteria.
            </p>

            <button
              onClick={() => {
                setSearchQuery("");
                setProjectFilter("all");
                setSortOption("newest");
              }}
              className="mt-6 rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {filteredProjects.map((project, index) => {
              const membership = project.members.find(
                (member) => member.userId === user?.id,
              );

              const isOwner = membership?.role === "OWNER";
              const totalTasks = project._count?.tasks ?? 0;
              const completedTasks = project.completedTasks ?? 0;
              const isRecentlyUpdated =
                Date.now() - new Date(project.updatedAt).getTime() <
                24 * 60 * 60 * 1000;

              const progress =
                totalTasks > 0
                  ? Math.round((completedTasks / totalTasks) * 100)
                  : 0;

              const statusCounts = project.taskStatusCounts ?? {
                todo: 0,
                inProgress: 0,
                done: 0,
              };

              return (
                <article
                  key={project.id}
                  className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-indigo-200 hover:shadow-xl hover:shadow-indigo-950/[0.06] dark:border-slate-700 dark:bg-slate-900 dark:hover:border-indigo-800 dark:hover:shadow-black/20"
                >
                  {/* TOP ACCENT */}
                  <div
                    className={`h-1.5 w-full ${projectColors[index % projectColors.length]}`}
                  />

                  <div className="flex flex-1 flex-col p-6">
                    {/* HEADER */}
                    <div className="flex items-start justify-between gap-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
                          isOwner
                            ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300"
                            : "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300"
                        }`}
                      >
                        {isOwner ? (
                          <Crown size={13} />
                        ) : (
                          <UserRound size={13} />
                        )}
                        {isOwner ? "Owner" : "Member"}
                      </span>

                      {isOwner && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProject(project);
                              setEditName(project.name);
                              setEditDescription(project.description || "");
                            }}
                            title="Edit project"
                            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-400 dark:hover:border-indigo-800 dark:hover:bg-indigo-950/50 dark:hover:text-indigo-400"
                          >
                            <Pencil size={16} />
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeletingProject(project)}
                            title="Delete project"
                            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:text-slate-400 dark:hover:border-red-900 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* PROJECT DETAILS */}
                    <div className="mt-6">
                      <h4 className="truncate text-lg font-bold tracking-tight text-[#202C45] transition-colors group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-400">
                        {project.name}
                      </h4>

                      <p className="mt-2 min-h-[48px] text-sm leading-6 text-slate-500 dark:text-slate-400">
                        {project.description ||
                          "No description provided for this project."}
                      </p>
                    </div>

                    {/* CREATION DATE */}
                    <div className="mt-5 flex items-center gap-2 text-xs font-medium text-slate-400 dark:text-slate-500">
                      <CalendarDays size={14} />
                      Created{" "}
                      {new Date(project.createdAt).toLocaleDateString(
                        undefined,
                        {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        },
                      )}
                    </div>

                    {/* LAST UPDATED */}
                    <div className="mt-3 flex items-center gap-2">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          isRecentlyUpdated ? "bg-emerald-500" : "bg-slate-300"
                        }`}
                      />

                      <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
                        {getLastUpdated(project.updatedAt)}
                      </span>

                      {isRecentlyUpdated && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                          Active
                        </span>
                      )}
                    </div>

                    {/* PROJECT PROGRESS */}
                    <div className="mt-5">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Project progress
                        </span>

                        <span className="text-xs font-bold text-[#202C45] dark:text-slate-100">
                          {progress}%
                        </span>
                      </div>

                      <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-indigo-500 transition-all duration-500"
                          style={{ width: `${progress}%` }}
                        />
                      </div>

                      <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">
                        {completedTasks} of {totalTasks} tasks completed
                      </p>
                    </div>

                    {/* TASK STATUS BREAKDOWN */}
                    <div className="mt-4 grid grid-cols-3 gap-2">
                      <div className="rounded-xl bg-slate-50 px-2 py-3 text-center dark:bg-slate-800">
                        <p className="text-lg font-bold text-slate-700 dark:text-slate-200">
                          {statusCounts.todo}
                        </p>
                        <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                          To Do
                        </p>
                      </div>

                      <div className="rounded-xl bg-blue-50 px-2 py-3 text-center dark:bg-blue-950/40">
                        <p className="text-lg font-bold text-blue-600 dark:text-blue-400">
                          {statusCounts.inProgress}
                        </p>
                        <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-blue-500 dark:text-blue-400">
                          In Progress
                        </p>
                      </div>

                      <div className="rounded-xl bg-emerald-50 px-2 py-3 text-center dark:bg-emerald-950/40">
                        <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                          {statusCounts.done}
                        </p>
                        <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-500 dark:text-emerald-400">
                          Done
                        </p>
                      </div>
                    </div>

                    {/* DIVIDER */}
                    <div className="my-5 border-t border-slate-100 dark:border-slate-800" />

                    {/* TEAM AND TASKS */}
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                          Team members
                        </p>

                        <div className="mt-3 flex items-center">
                          {project.members.slice(0, 4).map((member, i) => (
                            <div
                              key={member.userId}
                              title={member.user.name}
                              className={`-ml-2 flex h-9 w-9 items-center justify-center rounded-full border-[3px] border-white text-[10px] font-bold text-white first:ml-0 dark:border-slate-900 ${
                                projectColors[i % projectColors.length]
                              }`}
                            >
                              {getInitials(member.user.name)}
                            </div>
                          ))}

                          {project.members.length > 4 && (
                            <span className="ml-2 flex h-8 items-center rounded-full bg-slate-100 px-2.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              +{project.members.length - 4}
                            </span>
                          )}

                          {project.members.length === 0 && (
                            <span className="mt-2 text-xs text-slate-400 dark:text-slate-500">
                              No members yet
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="rounded-xl bg-slate-50 px-4 py-3 text-right transition-colors group-hover:bg-indigo-50 dark:bg-slate-800 dark:group-hover:bg-indigo-950/40">
                        <div className="flex items-center justify-end gap-1.5 text-slate-400 dark:text-slate-500">
                          <ListTodo size={14} />
                          <span className="text-[11px] font-bold uppercase tracking-wider">
                            Tasks
                          </span>
                        </div>

                        <p className="mt-1 text-xl font-bold text-[#202C45] dark:text-slate-100">
                          {project._count?.tasks ?? 0}
                        </p>
                      </div>
                    </div>

                    {/* MANAGE MEMBERS */}
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => setManagingProject(project)}
                        className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm font-semibold text-indigo-700 transition hover:border-indigo-300 hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/70"
                      >
                        <Users size={17} />
                        Manage Members
                      </button>
                    )}

                    {/* OPEN PROJECT */}
                    <Link
                      href={`/projects/${project.id}`}
                      className="mt-6 flex w-full items-center justify-center rounded-xl bg-[#202C45] px-4 py-3.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:bg-indigo-600 hover:shadow-lg hover:shadow-indigo-600/20 active:scale-[0.98]"
                    >
                      <span>Open project</span>
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* MANAGE MEMBERS MODAL */}
      {managingProject && (
        <ManageMembersModal
          projectId={managingProject.id}
          projectName={managingProject.name}
          onClose={() => setManagingProject(null)}
          onMembersChanged={() => {
            fetchProjects().catch((err) => {
              setError(
                err instanceof Error
                  ? err.message
                  : "Failed to refresh projects.",
              );
            });
          }}
        />
      )}

      {/* EDIT PROJECT MODAL */}
      {editingProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900 sm:p-8">
            <div className="mb-6 flex items-start justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Project settings
                </p>

                <h3 className="mt-2 text-xl font-bold text-[#202C45] dark:text-slate-100">
                  Edit project
                </h3>

                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Update your project's information.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setEditingProject(null)}
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleUpdateProject} className="space-y-5">
              <div>
                <label
                  htmlFor="editProjectName"
                  className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  Project name
                </label>

                <input
                  id="editProjectName"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  minLength={2}
                  maxLength={100}
                  required
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
                />
              </div>

              <div>
                <label
                  htmlFor="editProjectDescription"
                  className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  Description
                </label>

                <textarea
                  id="editProjectDescription"
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  maxLength={500}
                  rows={4}
                  className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
                />
              </div>

              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setEditingProject(null)}
                  disabled={savingEdit}
                  className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={savingEdit}
                  className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Save size={16} />
                  {savingEdit ? "Saving..." : "Save changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE PROJECT MODAL */}
      {deletingProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 dark:bg-red-950/40">
              <Trash2 className="text-red-600 dark:text-red-400" size={23} />
            </div>

            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Delete project?
            </h2>

            <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
              Are you sure you want to delete{" "}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {deletingProject.name}
              </span>
              ? This action cannot be undone, and its tasks and project data
              will also be deleted.
            </p>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeletingProject(null)}
                disabled={isDeleting}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleDeleteProject}
                disabled={isDeleting}
                className="flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Trash2 size={16} />
                {isDeleting ? "Deleting..." : "Delete project"}
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="mt-12 border-t border-slate-200 pt-6 text-center text-xs text-slate-400 dark:border-slate-800 dark:text-slate-500">
        Workify · Organize work. Collaborate better.
      </footer>
    </>
  );
}

export default function MyProjectsPage() {
  return (
    <WorkspaceLayout>
      <MyProjectsContent />
    </WorkspaceLayout>
  );
}
