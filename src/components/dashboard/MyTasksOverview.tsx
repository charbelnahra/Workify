"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ListTodo,
  RefreshCw,
  Search,
  Filter,
  CircleDashed,
  PlayCircle,
  TrendingUp,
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

type Overview = {
  myTasks: DashboardTask[];
  upcomingTasks: DashboardTask[];
  overdueTasks: DashboardTask[];
};

type StatusFilter = "ALL" | "TODO" | "IN_PROGRESS";
type PriorityFilter = "ALL" | "LOW" | "MEDIUM" | "HIGH" | "URGENT";

const priorityStyles: Record<string, string> = {
  LOW: "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
  MEDIUM: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
  HIGH: "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
  URGENT: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
};

const statusLabels: Record<string, string> = {
  TODO: "To Do",
  IN_PROGRESS: "In Progress",
  DONE: "Done",
};

function formatDate(date: string | null) {
  if (!date) return "No due date";

  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function TaskSection({
  title,
  description,
  icon: Icon,
  tasks,
  emptyMessage,
  accent,
}: {
  title: string;
  description: string;
  icon: typeof ListTodo;
  tasks: DashboardTask[];
  emptyMessage: string;
  accent: string;
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors dark:border-slate-700 dark:bg-slate-900">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={`rounded-xl p-2.5 ${accent}`}>
            <Icon size={20} />
          </div>

          <div>
            <h2 className="font-semibold text-[#202C45] dark:text-slate-100">
              {title}
            </h2>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              {description}
            </p>
          </div>
        </div>

        <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
          {tasks.length}
        </span>
      </div>

      {tasks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center dark:border-slate-700">
          <CheckCircle2 className="mx-auto mb-2 text-emerald-500" size={25} />
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {emptyMessage}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {tasks.map((task) => (
            <Link
              key={task.id}
              href={`/projects/${task.project.id}`}
              className="block rounded-xl border border-slate-100 p-4 transition hover:border-indigo-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:border-indigo-500/50 dark:hover:bg-slate-800"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-[#202C45] dark:text-slate-100">
                    {task.title}
                  </h3>

                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {task.project.name}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                      priorityStyles[task.priority] ?? priorityStyles.LOW
                    }`}
                  >
                    {task.priority}
                  </span>

                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                    {statusLabels[task.status] ?? task.status}
                  </span>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <CalendarDays size={14} />
                {formatDate(task.dueDate)}
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

function SummaryCard({
  title,
  value,
  description,
  icon: Icon,
  accent,
}: {
  title: string;
  value: number;
  description: string;
  icon: typeof ListTodo;
  accent: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
          {title}
        </p>

        <span
          className={`flex h-10 w-10 items-center justify-center rounded-xl ${accent}`}
        >
          <Icon size={21} />
        </span>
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

export default function MyTasksOverview() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>("ALL");

  async function fetchOverview() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/dashboard/overview", {
        credentials: "include",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to load your tasks.");
      }

      setOverview({
        myTasks: Array.isArray(result.overview?.myTasks)
          ? result.overview.myTasks
          : [],
        upcomingTasks: Array.isArray(result.overview?.upcomingTasks)
          ? result.overview.upcomingTasks
          : [],
        overdueTasks: Array.isArray(result.overview?.overdueTasks)
          ? result.overview.overdueTasks
          : [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchOverview();
  }, []);

  const myTasks = overview?.myTasks ?? [];
  const upcomingTasks = overview?.upcomingTasks ?? [];
  const overdueTasks = overview?.overdueTasks ?? [];

  const inProgressCount = myTasks.filter(
    (task) => task.status === "IN_PROGRESS",
  ).length;

  const todoCount = myTasks.filter((task) => task.status === "TODO").length;

  const filteredTasks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return myTasks.filter((task) => {
      const matchesSearch =
        !query ||
        task.title.toLowerCase().includes(query) ||
        task.project.name.toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "ALL" || task.status === statusFilter;

      const matchesPriority =
        priorityFilter === "ALL" || task.priority === priorityFilter;

      return matchesSearch && matchesStatus && matchesPriority;
    });
  }, [myTasks, searchQuery, statusFilter, priorityFilter]);

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    statusFilter !== "ALL" ||
    priorityFilter !== "ALL";

  if (loading) {
    return (
      <div className="space-y-5">
        {[1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-56 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-5 dark:border-red-900/50 dark:bg-red-950/30">
        <div className="flex items-center gap-2 text-red-700 dark:text-red-300">
          <AlertCircle size={19} />
          <p className="text-sm font-medium">{error}</p>
        </div>

        <button
          onClick={fetchOverview}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-red-100 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-200 dark:bg-red-900/40 dark:text-red-300 dark:hover:bg-red-900/60"
        >
          <RefreshCw size={15} />
          Try again
        </button>
      </div>
    );
  }

  if (!overview) return null;

  return (
    <div className="space-y-7">
      {/* PAGE INTRO */}
      <div>
        <h1 className="text-2xl font-bold text-[#202C45] dark:text-slate-100">
          My Tasks
        </h1>

        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Keep track of your tasks, deadlines, and priorities.
        </p>
      </div>

      {/* SUMMARY */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          title="My tasks"
          value={myTasks.length}
          description="Assigned unfinished tasks"
          icon={ListTodo}
          accent="bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400"
        />

        <SummaryCard
          title="To do"
          value={todoCount}
          description="Tasks waiting to start"
          icon={CircleDashed}
          accent="bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
        />

        <SummaryCard
          title="In progress"
          value={inProgressCount}
          description="Tasks currently underway"
          icon={PlayCircle}
          accent="bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400"
        />

        <SummaryCard
          title="Overdue"
          value={overdueTasks.length}
          description="Tasks past their due date"
          icon={AlertCircle}
          accent="bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400"
        />
      </section>

      {/* WORKLOAD OVERVIEW */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-[#202C45] dark:text-slate-100">
              Your workload
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Breakdown of your unfinished assigned tasks.
            </p>
          </div>

          <TrendingUp className="text-indigo-500" size={22} />
        </div>

        <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
          {myTasks.length > 0 && (
            <>
              <div
                className="bg-slate-400 transition-all"
                style={{ width: `${(todoCount / myTasks.length) * 100}%` }}
              />
              <div
                className="bg-blue-500 transition-all"
                style={{
                  width: `${(inProgressCount / myTasks.length) * 100}%`,
                }}
              />
            </>
          )}
        </div>

        <div className="mt-4 flex flex-wrap gap-5">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
            To Do ({todoCount})
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-500" />
            In Progress ({inProgressCount})
          </div>
        </div>
      </section>

      {/* MY TASKS */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                <ListTodo size={20} />
              </div>

              <h2 className="font-semibold text-[#202C45] dark:text-slate-100">
                My Tasks
              </h2>

              <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                {filteredTasks.length}
              </span>
            </div>

            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Your assigned unfinished tasks.
            </p>
          </div>
        </div>

        {/* SEARCH AND FILTERS */}
        <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="relative md:col-span-1">
            <Search
              size={17}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks or projects..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
            />
          </div>

          <div className="relative">
            <Filter
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="w-full appearance-none rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-600 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              <option value="ALL">All statuses</option>
              <option value="TODO">To Do</option>
              <option value="IN_PROGRESS">In Progress</option>
            </select>
          </div>

          <select
            value={priorityFilter}
            onChange={(e) =>
              setPriorityFilter(e.target.value as PriorityFilter)
            }
            className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            <option value="ALL">All priorities</option>
            <option value="LOW">Low priority</option>
            <option value="MEDIUM">Medium priority</option>
            <option value="HIGH">High priority</option>
            <option value="URGENT">Urgent priority</option>
          </select>
        </div>

        {filteredTasks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center dark:border-slate-700">
            <CheckCircle2 className="mx-auto mb-2 text-emerald-500" size={27} />

            <p className="font-medium text-[#202C45] dark:text-slate-100">
              {hasActiveFilters ? "No matching tasks" : "No pending tasks"}
            </p>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {hasActiveFilters
                ? "Try adjusting your search or filters."
                : "You're all caught up with your assigned tasks."}
            </p>

            {hasActiveFilters && (
              <button
                onClick={() => {
                  setSearchQuery("");
                  setStatusFilter("ALL");
                  setPriorityFilter("ALL");
                }}
                className="mt-4 text-sm font-semibold text-indigo-600 hover:text-indigo-800 dark:text-indigo-400 dark:hover:text-indigo-300"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredTasks.map((task) => (
              <Link
                key={task.id}
                href={`/projects/${task.project.id}`}
                className="block rounded-xl border border-slate-100 p-4 transition hover:border-indigo-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:border-indigo-500/50 dark:hover:bg-slate-800"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-[#202C45] dark:text-slate-100">
                      {task.title}
                    </h3>

                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {task.project.name}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                        priorityStyles[task.priority] ?? priorityStyles.LOW
                      }`}
                    >
                      {task.priority}
                    </span>

                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                      {statusLabels[task.status] ?? task.status}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <CalendarDays size={14} />
                  {formatDate(task.dueDate)}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* UPCOMING AND OVERDUE */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <TaskSection
          title="Upcoming Deadlines"
          description="Tasks due within the next 7 days"
          icon={Clock3}
          tasks={upcomingTasks}
          emptyMessage="No upcoming deadlines."
          accent="bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400"
        />

        <TaskSection
          title="Overdue Tasks"
          description="Tasks that have passed their due date"
          icon={AlertCircle}
          tasks={overdueTasks}
          emptyMessage="You're all caught up!"
          accent="bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400"
        />
      </div>
    </div>
  );
}
