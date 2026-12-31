"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  addDays,
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  isWithinInterval,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
  subWeeks,
} from "date-fns";

import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ChevronDown,
  Clock3,
  Loader2,
  X,
} from "lucide-react";

import WorkspaceLayout from "@/components/dashboard/WorkspaceLayout";
import TaskDetailsModal from "@/components/projects/TaskDetailsModal";
import { useWebSocket } from "@/components/providers/WebSocketProvider";

type CalendarView = "month" | "week" | "day";

type Task = {
  id: string;
  title: string;
  description?: string | null;
  status: "TODO" | "IN_PROGRESS" | "DONE";
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  startDate: string | null;
  dueDate: string | null;
  project: {
    id: string;
    name: string;
  };
  assignee?: {
    id: string;
    name: string;
    email?: string;
  } | null;
  creator?: {
    id: string;
    name: string;
    email?: string;
  };
  labels?: {
    id: string;
    name: string;
    color: string;
  }[];
  _count?: {
    comments: number;
  };
};

const priorityStyles = {
  LOW: {
    label: "Low",
    color:
      "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-700/70 dark:text-slate-200",
    dot: "bg-slate-400",
  },
  MEDIUM: {
    label: "Medium",
    color:
      "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300",
    dot: "bg-blue-500",
  },
  HIGH: {
    label: "High",
    color:
      "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-800 dark:bg-orange-950/50 dark:text-orange-300",
    dot: "bg-orange-500",
  },
  URGENT: {
    label: "Urgent",
    color:
      "border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300",
    dot: "bg-red-500",
  },
};

const weekDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function CalendarPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [currentDate, setCurrentDate] = useState<Date>(new Date(2026, 0, 1));

  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setCurrentDate(new Date());
    setMounted(true);
  }, []);
  const [view, setView] = useState<CalendarView>("month");

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const [selectedProject, setSelectedProject] = useState("ALL");
  const [selectedPriority, setSelectedPriority] = useState("ALL");
  const [selectedStatus, setSelectedStatus] = useState("ALL");

  const { lastEvent } = useWebSocket();

  useEffect(() => {
    setCurrentDate(new Date());
  }, []);

  const loadTasks = useCallback(async () => {
    try {
      setError("");

      const response = await fetch("/api/tasks", {
        credentials: "include",
        cache: "no-store",
      });

      if (response.status === 401) {
        window.location.href = "/login";
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to load calendar tasks");
      }

      setTasks(data.tasks || []);
    } catch (err) {
      console.error("Calendar loading error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading tasks.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  useEffect(() => {
    if (!lastEvent) return;

    const calendarEvents = [
      "TASK_CREATED",
      "TASK_UPDATED",
      "TASK_DELETED",
      "TASK_ASSIGNED",
      "TASK_STATUS_UPDATED",
      "TASK_DUE_DATE_UPDATED",
    ];

    if (calendarEvents.includes(lastEvent.type)) {
      loadTasks();
    }
  }, [lastEvent, loadTasks]);

  const projects = useMemo(() => {
    const uniqueProjects = new Map<string, string>();

    tasks.forEach((task) => {
      if (task.project) {
        uniqueProjects.set(task.project.id, task.project.name);
      }
    });

    return Array.from(uniqueProjects, ([id, name]) => ({
      id,
      name,
    })).sort((a, b) => a.name.localeCompare(b.name));
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      const matchesProject =
        selectedProject === "ALL" || task.project?.id === selectedProject;

      const matchesPriority =
        selectedPriority === "ALL" || task.priority === selectedPriority;

      const matchesStatus =
        selectedStatus === "ALL" || task.status === selectedStatus;

      return matchesProject && matchesPriority && matchesStatus;
    });
  }, [tasks, selectedProject, selectedPriority, selectedStatus]);

  const calendarDays = useMemo(() => {
    if (view === "month") {
      const start = startOfWeek(startOfMonth(currentDate), {
        weekStartsOn: 1,
      });

      const end = endOfWeek(endOfMonth(currentDate), {
        weekStartsOn: 1,
      });

      return eachDayOfInterval({ start, end });
    }

    if (view === "week") {
      const start = startOfWeek(currentDate, {
        weekStartsOn: 1,
      });

      const end = endOfWeek(currentDate, {
        weekStartsOn: 1,
      });

      return eachDayOfInterval({ start, end });
    }

    return [currentDate];
  }, [currentDate, view]);

  const getTasksForDay = (day: Date) => {
    return filteredTasks
      .filter((task) => {
        const taskDate = task.startDate || task.dueDate;

        return taskDate && isSameDay(new Date(taskDate), day);
      })
      .sort((a, b) => {
        const priorityOrder = {
          URGENT: 0,
          HIGH: 1,
          MEDIUM: 2,
          LOW: 3,
        };

        return priorityOrder[a.priority] - priorityOrder[b.priority];
      });
  };

  const navigatePrevious = () => {
    if (view === "month") {
      setCurrentDate((date) => subMonths(date, 1));
    } else if (view === "week") {
      setCurrentDate((date) => subWeeks(date, 1));
    } else {
      setCurrentDate((date) => addDays(date, -1));
    }
  };

  const navigateNext = () => {
    if (view === "month") {
      setCurrentDate((date) => addMonths(date, 1));
    } else if (view === "week") {
      setCurrentDate((date) => addWeeks(date, 1));
    } else {
      setCurrentDate((date) => addDays(date, 1));
    }
  };

  const getDateHeading = () => {
    if (view === "month") {
      return format(currentDate, "MMMM yyyy");
    }

    if (view === "day") {
      return format(currentDate, "EEEE, MMMM d, yyyy");
    }

    const start = startOfWeek(currentDate, { weekStartsOn: 1 });
    const end = endOfWeek(currentDate, { weekStartsOn: 1 });

    if (isSameMonth(start, end)) {
      return `${format(start, "MMM d")} – ${format(end, "d, yyyy")}`;
    }

    return `${format(start, "MMM d")} – ${format(end, "MMM d, yyyy")}`;
  };

  const overdueCount = filteredTasks.filter(
    (task) =>
      task.status !== "DONE" &&
      task.dueDate &&
      new Date(task.dueDate) < startOfDay(new Date()),
  ).length;

  const upcomingCount = filteredTasks.filter((task) => {
    const taskDate = task.startDate || task.dueDate;

    return (
      task.status !== "DONE" &&
      !!taskDate &&
      isWithinInterval(new Date(taskDate), {
        start: startOfDay(new Date()),
        end: new Date(
          startOfDay(new Date()).getTime() + 7 * 24 * 60 * 60 * 1000,
        ),
      })
    );
  }).length;

  const handleTaskDeleted = (deletedTaskId: string) => {
    setTasks((previous) =>
      previous.filter((task) => task.id !== deletedTaskId),
    );

    setSelectedTaskId(null);
  };

  const handleCloseTask = () => {
    setSelectedTaskId(null);
    loadTasks();
  };

  if (!mounted) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--background)]">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
      </div>
    );
  }

  return (
    <WorkspaceLayout>
      <div className="min-h-screen w-full min-w-0 max-w-full overflow-x-clip bg-[var(--background)] text-[var(--foreground)] transition-colors duration-200">
        <main className="mx-auto w-full min-w-0 max-w-[1600px] overflow-x-clip px-3 pt-2 pb-7 sm:px-6 sm:pt-3 lg:px-8 lg:pt-4">
          {/* Page heading */}
          <div className="mb-5 flex flex-col justify-between gap-2 lg:flex-row lg:items-end">
            <div>
              <div className="mb-2 flex items-center gap-2 text-sm font-semibold dark:text-indigo-400">
                <CalendarDays size={20} />
                <h2 className="text-lg font-bold tracking-tight dark:text-slate-100 sm:text-3xl">
                  Calendar
                </h2>
              </div>

              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                Keep track of deadlines and upcoming tasks across your projects.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 dark:border-slate-700 dark:bg-slate-800">
                <p className="text-xs font-medium text-slate-400">
                  Upcoming this week
                </p>
                <p className="mt-1 text-xl font-bold text-[#2B4162] dark:text-slate-100">
                  {upcomingCount}
                </p>
              </div>

              <div className="rounded-xl border border-red-100 bg-white px-4 py-2.5 dark:border-red-900/50 dark:bg-slate-800">
                <p className="text-xs font-medium text-slate-400">
                  Overdue tasks
                </p>
                <p className="mt-1 text-xl font-bold text-red-600 dark:text-red-400">
                  {overdueCount}
                </p>
              </div>
            </div>
          </div>

          {/* Filters */}
          <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <FilterSelect
                  value={selectedProject}
                  onChange={setSelectedProject}
                  options={[
                    { value: "ALL", label: "All projects" },
                    ...projects.map((project) => ({
                      value: project.id,
                      label: project.name,
                    })),
                  ]}
                />

                <FilterSelect
                  value={selectedPriority}
                  onChange={setSelectedPriority}
                  options={[
                    { value: "ALL", label: "All priorities" },
                    { value: "LOW", label: "Low priority" },
                    { value: "MEDIUM", label: "Medium priority" },
                    { value: "HIGH", label: "High priority" },
                    { value: "URGENT", label: "Urgent priority" },
                  ]}
                />

                <FilterSelect
                  value={selectedStatus}
                  onChange={setSelectedStatus}
                  options={[
                    { value: "ALL", label: "All statuses" },
                    { value: "TODO", label: "To Do" },
                    { value: "IN_PROGRESS", label: "In Progress" },
                    { value: "DONE", label: "Done" },
                  ]}
                />

                {(selectedProject !== "ALL" ||
                  selectedPriority !== "ALL" ||
                  selectedStatus !== "ALL") && (
                  <button
                    onClick={() => {
                      setSelectedProject("ALL");
                      setSelectedPriority("ALL");
                      setSelectedStatus("ALL");
                    }}
                    className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-red-600 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-red-400"
                  >
                    <X size={14} />
                    Clear filters
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {(["month", "week", "day"] as CalendarView[]).map((item) => (
                  <button
                    key={item}
                    onClick={() => setView(item)}
                    className={`rounded-lg px-4 py-2 text-sm font-semibold capitalize transition ${
                      view === item
                        ? "bg-[#2B4162] text-white shadow-sm dark:bg-indigo-600"
                        : "text-slate-500 hover:bg-slate-100 hover:text-[#2B4162] dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100"
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Calendar */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
            {/* Calendar navigation */}
            <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 dark:border-slate-700 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-bold text-[#2B4162] dark:text-slate-100">
                  {getDateHeading()}
                </h2>

                <button
                  onClick={() => setCurrentDate(new Date())}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-[#385F71] hover:text-[#385F71] dark:border-slate-600 dark:text-slate-300 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
                >
                  Today
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={navigatePrevious}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-50 hover:text-[#2B4162] dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                  aria-label="Previous period"
                >
                  <ArrowLeft size={17} />
                </button>

                <button
                  onClick={navigateNext}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-50 hover:text-[#2B4162] dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                  aria-label="Next period"
                >
                  <ArrowRight size={17} />
                </button>
              </div>
            </div>

            {loading ? (
              <div className="flex min-h-[450px] flex-col items-center justify-center gap-3 text-slate-400 dark:text-slate-500">
                <Loader2
                  size={32}
                  className="animate-spin text-[#385F71] dark:text-indigo-400"
                />
                <p className="text-sm font-medium">Loading your calendar...</p>
              </div>
            ) : error ? (
              <div className="flex min-h-[400px] flex-col items-center justify-center px-6 text-center">
                <AlertCircle size={36} className="mb-3 text-red-400" />
                <h3 className="font-bold text-slate-700 dark:text-slate-200">
                  Couldn't load calendar
                </h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {error}
                </p>
                <button
                  onClick={loadTasks}
                  className="mt-4 rounded-lg bg-[#2B4162] px-4 py-2 text-sm font-semibold text-white hover:bg-[#385F71] dark:bg-indigo-600 dark:hover:bg-indigo-500"
                >
                  Try again
                </button>
              </div>
            ) : (
              <>
                {/* Month and week header */}
                {view !== "day" && (
                  <div className="grid w-full min-w-0 grid-cols-[repeat(7,minmax(0,1fr))] border-b border-slate-200 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-900/60">
                    {weekDays.map((day) => (
                      <div
                        key={day}
                        className="min-w-0 py-2 text-center text-[9px] font-bold uppercase tracking-wide text-slate-400 sm:py-3 sm:text-xs dark:text-slate-500"
                      >
                        {day}
                      </div>
                    ))}
                  </div>
                )}

                {/* Calendar grid */}
                <div
                  className={
                    view === "month" || view === "week"
                      ? "grid w-full min-w-0 grid-cols-[repeat(7,minmax(0,1fr))]"
                      : "grid w-full min-w-0 grid-cols-1"
                  }
                >
                  {calendarDays.map((day) => {
                    const dayTasks = getTasksForDay(day);
                    const outsideMonth =
                      view === "month" && !isSameMonth(day, currentDate);

                    return (
                      <div
                        key={day.toISOString()}
                        className={`min-h-[90px] min-w-0 overflow-hidden border-b border-r border-slate-100 p-1 transition dark:border-slate-700 sm:min-h-[145px] sm:p-2 ${
                          outsideMonth
                            ? "bg-slate-50/60 dark:bg-slate-900/40"
                            : "bg-white dark:bg-slate-800"
                        } ${view === "day" ? "min-h-[450px] p-4 sm:p-6" : ""}`}
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <button
                            onClick={() => {
                              setCurrentDate(day);
                              setView("day");
                            }}
                            className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-semibold transition sm:h-8 sm:min-w-8 sm:px-2 sm:text-sm ${
                              isToday(day)
                                ? "bg-[#2B4162] text-white dark:bg-indigo-600"
                                : outsideMonth
                                  ? "text-slate-300 hover:bg-slate-200 dark:text-slate-600 dark:hover:bg-slate-700"
                                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                            }`}
                          >
                            {format(day, "d")}
                          </button>

                          {view === "day" && (
                            <span className="text-xs font-semibold text-slate-400 dark:text-slate-500">
                              {format(day, "EEEE")}
                            </span>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          {/* Full task cards remain visible on desktop in month view,
                              and on all screen sizes in week/day views. */}
                          <div
                            className={
                              view === "month" ? "hidden sm:block" : "block"
                            }
                          >
                            {dayTasks
                              .slice(0, view === "month" ? 3 : 100)
                              .map((task) => {
                                const priority = priorityStyles[task.priority];

                                const isOverdue =
                                  task.status !== "DONE" &&
                                  !!task.dueDate &&
                                  new Date(task.dueDate) <
                                    startOfDay(new Date());

                                return (
                                  <button
                                    key={task.id}
                                    onClick={() => setSelectedTaskId(task.id)}
                                    title={`${task.title} · ${task.project?.name ?? "Project"} · ${priority.label}`}
                                    className={`w-full min-w-0 overflow-hidden rounded-md border px-1 py-1 text-left transition hover:shadow-sm sm:rounded-lg sm:px-2 sm:py-1.5 ${
                                      priority.color
                                    } ${task.status === "DONE" ? "opacity-60" : ""}`}
                                  >
                                    <div className="flex items-start gap-1.5">
                                      <span
                                        className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${priority.dot}`}
                                      />

                                      <div className="min-w-0 flex-1">
                                        <p
                                          className={`truncate text-[9px] font-semibold leading-tight sm:text-[11px] ${
                                            task.status === "DONE"
                                              ? "line-through"
                                              : ""
                                          }`}
                                        >
                                          {task.title}
                                        </p>

                                        {view !== "month" && (
                                          <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px] opacity-75">
                                            <span className="truncate">
                                              {task.project?.name}
                                            </span>

                                            {task.assignee && (
                                              <>
                                                <span>·</span>
                                                <span className="truncate">
                                                  {task.assignee.name}
                                                </span>
                                              </>
                                            )}
                                          </div>
                                        )}

                                        {isOverdue && (
                                          <span className="mt-1 block text-[9px] font-bold uppercase tracking-wide text-red-600 dark:text-red-400">
                                            Overdue
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </button>
                                );
                              })}

                            {view === "month" && dayTasks.length > 3 && (
                              <button
                                onClick={() => {
                                  setCurrentDate(day);
                                  setView("day");
                                }}
                                className="w-full rounded-md px-2 py-1 text-left text-[10px] font-bold text-[#385F71] transition hover:bg-slate-100 dark:text-indigo-400 dark:hover:bg-slate-700"
                              >
                                +{dayTasks.length - 3} more
                              </button>
                            )}

                            {view === "day" && dayTasks.length === 0 && (
                              <div className="flex min-h-[250px] items-center justify-center">
                                <div className="text-center">
                                  <CalendarDays
                                    size={28}
                                    className="mx-auto mb-2 text-slate-200 dark:text-slate-600"
                                  />
                                  <p className="text-sm text-slate-400 dark:text-slate-500">
                                    No tasks due on this day
                                  </p>
                                </div>
                              </div>
                            )}
                          </div>

                          {/* On mobile, show priority-colored dots instead of task cards. */}
                          {view === "month" && (
                            <div className="flex flex-wrap justify-center gap-1 pt-1 sm:hidden">
                              {dayTasks.slice(0, 12).map((task) => (
                                <span
                                  key={task.id}
                                  title={`${task.title} · ${priorityStyles[task.priority].label}`}
                                  aria-label={`${task.title}, ${priorityStyles[task.priority].label} priority`}
                                  className={`h-2 w-2 rounded-full ${
                                    priorityStyles[task.priority].dot
                                  }`}
                                />
                              ))}

                              {dayTasks.length > 12 && (
                                <span className="text-[9px] font-semibold text-slate-500 dark:text-slate-400">
                                  +{dayTasks.length - 12}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>

          {/* Legend */}
          <section className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 dark:border-slate-700 dark:bg-slate-800">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">
                Priority legend
              </p>

              <div className="flex flex-wrap gap-4">
                {Object.entries(priorityStyles).map(([key, value]) => (
                  <div key={key} className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${value.dot}`} />
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {value.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-400 dark:text-slate-500">
              <Clock3 size={15} />
              Click a task to view its details
            </div>
          </section>

          {/* No tasks */}
          {!loading && !error && filteredTasks.length === 0 && (
            <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center dark:border-slate-600 dark:bg-slate-800">
              <CalendarDays
                size={30}
                className="mx-auto mb-2 text-slate-300 dark:text-slate-600"
              />
              <p className="font-semibold text-slate-600 dark:text-slate-200">
                No tasks found
              </p>
              <p className="mt-1 text-sm text-slate-400 dark:text-slate-500">
                Try changing your filters or add due dates to your project
                tasks.
              </p>
            </div>
          )}
        </main>

        {/* Task details modal */}
        {selectedTaskId && (
          <TaskDetailsModal
            taskId={selectedTaskId}
            onClose={handleCloseTask}
            onDeleted={handleTaskDeleted}
          />
        )}
      </div>
    </WorkspaceLayout>
  );
}

// Reusable filter dropdown
function FilterSelect({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  options: {
    value: string;
    label: string;
  }[];
}) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 min-w-[145px] appearance-none rounded-lg border border-slate-200 bg-white py-2 pl-3 pr-9 text-sm font-medium text-slate-600 outline-none transition focus:border-[#385F71] focus:ring-2 focus:ring-[#385F71]/10 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:focus:border-indigo-400 dark:focus:ring-indigo-400/10"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>

      <ChevronDown
        size={15}
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500"
      />
    </div>
  );
}
