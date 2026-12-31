"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  Suspense,
  useRef,
} from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Loader2,
  RefreshCw,
} from "lucide-react";
import TaskDetailsModal from "@/components/projects/TaskDetailsModal";

type Task = {
  id: string;
  title: string;
  description: string | null;
  status: "TODO" | "IN_PROGRESS" | "DONE";
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  startDate: string | null;
  dueDate: string | null;
  parentTaskId: string | null;
  assignee: {
    id: string;
    name: string | null;
    email: string;
  } | null;
  dependencies: {
    id: string;
    dependsOnTaskId: string;
    dependsOn: {
      id: string;
      title: string;
      status: string;
    };
  }[];
};

type Project = {
  id: string;
  name: string;
};

type ViewMode = "week" | "month";

const DAY_WIDTH = 60;
const TASK_COLUMN_WIDTH = 320;

function dateKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function parseDate(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function addDays(date: Date, amount: number) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + amount);
  return result;
}

function daysBetween(start: string, end: string) {
  return Math.round(
    (parseDate(end).getTime() - parseDate(start).getTime()) /
      (1000 * 60 * 60 * 24),
  );
}

function getTaskDates(task: Task) {
  const start = task.startDate
    ? task.startDate.slice(0, 10)
    : (task.dueDate?.slice(0, 10) ?? null);

  const end = task.dueDate
    ? task.dueDate.slice(0, 10)
    : (task.startDate?.slice(0, 10) ?? null);

  return { start, end };
}

function formatTimelineDate(value: string | null) {
  if (!value) return "Not set";

  const [year, month, day] = value.slice(0, 10).split("-").map(Number);

  return new Date(year, month - 1, day).toLocaleDateString("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const TASK_COLORS = [
  "bg-blue-500",
  "bg-purple-500",
  "bg-emerald-500",
  "bg-orange-500",
  "bg-pink-500",
  "bg-cyan-500",
  "bg-indigo-500",
  "bg-rose-500",
  "bg-amber-500",
  "bg-teal-500",
  "bg-violet-500",
  "bg-lime-600",
  "bg-fuchsia-500",
  "bg-sky-500",
  "bg-red-500",
  "bg-green-600",
  "bg-yellow-500",
  "bg-slate-500",
];

function getTaskColor(taskId: string, tasks: Task[]) {
  const taskIndex = tasks.findIndex((task) => task.id === taskId);

  if (taskIndex === -1) return "bg-blue-500";

  return TASK_COLORS[taskIndex % TASK_COLORS.length];
}

function ProjectTimelineContent() {
  const params = useParams();
  const router = useRouter();

  const projectId = params.projectId as string;
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 639px)");

    const updateScreenSize = () => {
      setIsMobile(mediaQuery.matches);
    };

    updateScreenSize();
    mediaQuery.addEventListener("change", updateScreenSize);

    return () => {
      mediaQuery.removeEventListener("change", updateScreenSize);
    };
  }, []);

  const dayWidth = isMobile ? 42 : DAY_WIDTH;
  const taskColumnWidth = isMobile ? 150 : TASK_COLUMN_WIDTH;

  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [viewMode, setViewMode] = useState<ViewMode>("month");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const dragRef = useRef<{
    taskId: string;
    startX: number;
    moved: boolean;
  } | null>(null);

  const suppressClickRef = useRef(false);

  const [anchorDate, setAnchorDate] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });

  const daysToShow =
    viewMode === "week"
      ? 7
      : new Date(
          anchorDate.getFullYear(),
          anchorDate.getMonth() + 1,
          0,
        ).getDate();

  const timelineStart = useMemo(() => {
    if (viewMode === "month") {
      return new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
    }

    const date = new Date(anchorDate);
    const day = date.getDay();
    date.setDate(date.getDate() - day);
    return date;
  }, [anchorDate, viewMode]);

  const dates = useMemo(
    () =>
      Array.from({ length: daysToShow }, (_, index) => {
        const date = new Date(timelineStart);
        date.setDate(date.getDate() + index);
        return date;
      }),
    [timelineStart, daysToShow],
  );

  const startKey = dateKey(timelineStart);

  const fetchTimeline = useCallback(async () => {
    try {
      setError("");

      const response = await fetch(`/api/projects/${projectId}/dependencies`);

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to load project timeline.");
      }

      setProject(data.project);
      setTasks(data.tasks);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    fetchTimeline();
  }, [fetchTimeline]);

  const scheduledTasks = useMemo(
    () => tasks.filter((task) => task.startDate || task.dueDate),
    [tasks],
  );

  const unscheduledTasks = useMemo(
    () => tasks.filter((task) => !task.startDate && !task.dueDate),
    [tasks],
  );

  function navigateTimeline(direction: number) {
    const next = new Date(anchorDate);

    if (viewMode === "week") {
      next.setDate(next.getDate() + direction * 7);
    } else {
      next.setDate(next.getDate() + direction * 30);
    }

    setAnchorDate(next);
  }

  function goToToday() {
    const today = new Date();

    setAnchorDate(
      viewMode === "month"
        ? new Date(today.getFullYear(), today.getMonth(), 1)
        : today,
    );
  }

  function fitAllTasks() {
    const taskDates = tasks.flatMap((task) => {
      const { start, end } = getTaskDates(task);
      return [start, end].filter((date): date is string => date !== null);
    });

    if (taskDates.length === 0) return;

    const earliest = [...taskDates].sort()[0];

    setAnchorDate(parseDate(earliest));
    setViewMode("month");
  }

  async function rescheduleTask(task: Task, days: number) {
    if (days === 0) return;

    const { start, end } = getTaskDates(task);

    if (!start || !end) return;

    const newStart = addDays(parseDate(start), days);
    const newEnd = addDays(parseDate(end), days);

    const newStartISO = newStart.toISOString();
    const newEndISO = newEnd.toISOString();

    const previousTasks = tasks;

    setTasks((current) =>
      current.map((item) =>
        item.id === task.id
          ? {
              ...item,
              startDate: newStartISO,
              dueDate: newEndISO,
            }
          : item,
      ),
    );

    try {
      const response = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          startDate: newStartISO,
          dueDate: newEndISO,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to reschedule task.");
      }
    } catch (error) {
      setTasks(previousTasks);

      alert(
        error instanceof Error ? error.message : "Could not reschedule task.",
      );
    }
  }

  function renderTaskBar(task: Task) {
    const { start, end } = getTaskDates(task);

    if (!start || !end) return null;

    const taskStart = daysBetween(startKey, start);
    const taskEnd = daysBetween(startKey, end);

    if (taskEnd < 0 || taskStart >= daysToShow) {
      return null;
    }

    const visibleStart = Math.max(0, taskStart);
    const visibleEnd = Math.min(daysToShow - 1, taskEnd);
    const visibleDuration = Math.max(1, visibleEnd - visibleStart + 1);

    return (
      <button
        key={task.id}
        onPointerDown={(event) => {
          if (event.button !== 0) return;

          dragRef.current = {
            taskId: task.id,
            startX: event.clientX,
            moved: false,
          };

          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!dragRef.current) return;

          if (Math.abs(event.clientX - dragRef.current.startX) > 5) {
            dragRef.current.moved = true;
          }
        }}
        onPointerUp={async (event) => {
          if (!dragRef.current) return;

          const drag = dragRef.current;
          dragRef.current = null;

          if (!drag.moved) return;

          const delta = Math.round((event.clientX - drag.startX) / dayWidth);

          if (delta !== 0) {
            suppressClickRef.current = true;
            await rescheduleTask(task, delta);
          }
        }}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
        onClick={() => {
          if (suppressClickRef.current) {
            suppressClickRef.current = false;
            return;
          }

          setSelectedTaskId(task.id);
        }}
        title={`${task.title}\nStart: ${start}\nDue: ${end}`}
        aria-label={`${task.title}, ${start} to ${end}`}
        className={`absolute top-7 h-6 touch-none rounded-md shadow-sm transition hover:brightness-110 active:cursor-grabbing ${getTaskColor(task.id, tasks)}`}
        style={{
          left: visibleStart * dayWidth + 3,
          width: Math.max(10, visibleDuration * dayWidth - 6),
          cursor: "grab",
        }}
      />
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-slate-50 dark:bg-slate-950">
        <Loader2 className="animate-spin text-indigo-600" size={30} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-8 dark:bg-slate-950">
        <div className="mx-auto max-w-4xl p-8">
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>

          <button
            onClick={fetchTimeline}
            className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 px-3 py-5 text-slate-900 transition-colors duration-200 dark:bg-slate-950 dark:text-slate-100 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-[1600px] space-y-7">
        {/* Header */}
        <div>
          <button
            onClick={() => router.push(`/projects/${projectId}`)}
            className="mb-5 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-500/40 dark:hover:bg-indigo-500/10 dark:hover:text-indigo-400"
          >
            Back to project
          </button>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                <CalendarDays size={16} />
                {project?.name}
              </div>

              <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Timeline
              </h1>

              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                View and track your project tasks across time.
              </p>
            </div>

            <button
              onClick={fetchTimeline}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RefreshCw size={16} />
              Refresh
            </button>
          </div>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-5 dark:border-slate-700 dark:bg-slate-900">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Total tasks
            </p>
            <p className="mt-2 text-xl font-bold text-slate-900 dark:text-slate-100 sm:text-2xl">
              {tasks.length}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-5 dark:border-slate-700 dark:bg-slate-900">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Scheduled
            </p>
            <p className="mt-2 text-xl font-bold text-indigo-600 dark:text-indigo-400 sm:text-2xl">
              {scheduledTasks.length}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-5 dark:border-slate-700 dark:bg-slate-900">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Unscheduled
            </p>
            <p className="mt-2 text-xl font-bold text-amber-600 dark:text-amber-400 sm:text-2xl">
              {unscheduledTasks.length}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-5 dark:border-slate-700 dark:bg-slate-900">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Completed
            </p>
            <p className="mt-2 text-xl font-bold text-emerald-600 dark:text-emerald-400 sm:text-2xl">
              {tasks.filter((task) => task.status === "DONE").length}
            </p>
          </div>
        </div>

        {/* Timeline */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-200 p-3 sm:p-5 dark:border-slate-700 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-bold text-slate-900 dark:text-slate-100">
                Project schedule
              </h2>

              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Select a task bar to view its details. Drag a bar to reschedule
                it.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <div className="flex rounded-xl border border-slate-200 p-1 dark:border-slate-700">
                <button
                  onClick={() => setViewMode("week")}
                  className={`rounded-lg px-2 sm:px-3 py-1.5 text-sm font-medium transition ${
                    viewMode === "week"
                      ? "bg-indigo-600 text-white"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  Week
                </button>

                <button
                  onClick={() => setViewMode("month")}
                  className={`rounded-lg px-2 sm:px-3 py-1.5 text-sm font-medium transition ${
                    viewMode === "month"
                      ? "bg-indigo-600 text-white"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  Month
                </button>
              </div>

              <button
                onClick={() => navigateTimeline(-1)}
                className="rounded-lg border border-slate-200 p-2 text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label="Previous period"
              >
                <ChevronLeft size={18} />
              </button>

              <button
                onClick={goToToday}
                className="rounded-lg border border-slate-200 px-2 sm:px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Today
              </button>

              <button
                onClick={() => navigateTimeline(1)}
                className="rounded-lg border border-slate-200 p-2 text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label="Next period"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>

          <div className="border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-700 dark:border-slate-800 dark:text-slate-200">
            {viewMode === "month"
              ? timelineStart.toLocaleDateString("en", {
                  month: "long",
                  year: "numeric",
                })
              : `${timelineStart.toLocaleDateString("en", {
                  month: "short",
                  day: "numeric",
                })} – ${dates[dates.length - 1].toLocaleDateString("en", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}`}
          </div>

          {/* Date grid */}
          <div className="w-full overflow-x-auto overscroll-x-contain">
            <div
              style={{
                minWidth: taskColumnWidth + daysToShow * dayWidth,
              }}
            >
              {/* Calendar header */}
              <div className="flex border-b border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                <div
                  className="sticky left-0 z-20 shrink-0 border-r border-slate-200 bg-slate-50 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                  style={{ width: taskColumnWidth }}
                >
                  Task
                </div>

                <div className="flex shrink-0">
                  {dates.map((date) => {
                    const isToday = dateKey(date) === dateKey(new Date());

                    return (
                      <div
                        key={date.toISOString()}
                        className={`flex h-14 shrink-0 flex-col items-center justify-center border-r border-slate-100 dark:border-slate-700 ${
                          isToday ? "bg-indigo-50 dark:bg-indigo-950/50" : ""
                        }`}
                        style={{ width: dayWidth }}
                      >
                        <span className="text-[10px] text-slate-400 dark:text-slate-500">
                          {date.toLocaleDateString("en", {
                            weekday: "short",
                          })}
                        </span>

                        <span
                          className={`mt-1 text-xs font-semibold ${
                            isToday
                              ? "text-indigo-700 dark:text-indigo-300"
                              : "text-slate-700 dark:text-slate-200"
                          }`}
                        >
                          {date.getDate()}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Task rows */}
              {scheduledTasks.length === 0 ? (
                <div className="px-6 py-16 text-center">
                  <CalendarDays
                    size={35}
                    className="mx-auto text-slate-300 dark:text-slate-600"
                  />

                  <p className="mt-3 font-semibold text-slate-700 dark:text-slate-200">
                    No scheduled tasks
                  </p>

                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Add start dates or due dates to your tasks to see them here.
                  </p>
                </div>
              ) : (
                scheduledTasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex border-b border-slate-100 transition hover:bg-slate-50/70 dark:border-slate-800 dark:hover:bg-slate-800/50"
                  >
                    {/* Task information */}
                    <button
                      onClick={() => setSelectedTaskId(task.id)}
                      className="sticky left-0 z-10 flex h-20 shrink-0 flex-col justify-center gap-1.5 border-r border-slate-200 bg-white px-2 text-left transition-colors hover:bg-indigo-50/40 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-indigo-950/30 sm:gap-2 sm:px-5"
                      style={{ width: taskColumnWidth }}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${getTaskColor(
                            task.id,
                            tasks,
                          )}`}
                        />

                        <span className="min-w-0 truncate text-xs font-bold text-slate-900 dark:text-slate-100 sm:text-sm">
                          {task.title}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pl-4">
                        <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                          <CalendarDays size={11} />
                          {formatTimelineDate(task.startDate)}
                        </span>

                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                          <Clock3 size={11} />
                          {formatTimelineDate(task.dueDate)}
                        </span>
                      </div>
                    </button>

                    {/* Timeline bar area */}
                    <div
                      className="relative h-20 shrink-0"
                      style={{
                        width: daysToShow * dayWidth,
                        backgroundImage:
                          "linear-gradient(to right, var(--timeline-grid) 1px, transparent 1px)",
                        backgroundSize: `${dayWidth}px 100%`,
                      }}
                    >
                      {renderTaskBar(task)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Legend */}
          <div className="flex flex-wrap gap-5 border-t border-slate-200 px-5 py-4 dark:border-slate-700">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
              To Do
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" />
              In Progress
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              Done
            </div>
          </div>
        </section>

        {/* Unscheduled tasks */}
        {unscheduledTasks.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-4 flex items-center gap-2">
              <Clock3 size={18} className="text-amber-500" />

              <h2 className="font-bold text-slate-900 dark:text-slate-100">
                Unscheduled tasks
              </h2>

              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                {unscheduledTasks.length}
              </span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {unscheduledTasks.map((task) => (
                <button
                  key={task.id}
                  onClick={() => setSelectedTaskId(task.id)}
                  className="flex w-full items-center justify-between gap-3 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <span className="truncate text-sm font-medium text-slate-700 dark:text-slate-200">
                    {task.title}
                  </span>

                  <span className="shrink-0 text-xs text-indigo-600 dark:text-indigo-400">
                    Set dates
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Task details modal */}
      {selectedTaskId && (
        <TaskDetailsModal
          taskId={selectedTaskId}
          onClose={() => setSelectedTaskId(null)}
          onUpdated={() => {
            fetchTimeline();
          }}
          onDeleted={(deletedTaskId) => {
            setTasks((current) =>
              current.filter((task) => task.id !== deletedTaskId),
            );

            setSelectedTaskId(null);
          }}
        />
      )}
    </main>
  );
}

export default function ProjectTimelinePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center bg-slate-50 dark:bg-slate-950">
          <Loader2 className="animate-spin text-indigo-600" size={30} />
        </div>
      }
    >
      <ProjectTimelineContent />
    </Suspense>
  );
}
