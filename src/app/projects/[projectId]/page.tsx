"use client";

import {
  useCallback,
  useEffect,
  useState,
  Suspense,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import { useParams, useRouter } from "next/navigation";
import { useTheme } from "@/components/providers/ThemeProvider";
import Link from "next/link";
import Image from "next/image";
import {
  GripVertical,
  FolderOpen,
  ClipboardList,
  CheckCircle2,
  TrendingUp,
  Plus,
  MessageSquare,
  Clock3,
  AlertCircle,
  CalendarRange,
  Moon,
  Sun,
  X,
  Trash2,
  UserMinus,
} from "lucide-react";

import TaskDetailsModal from "@/components/projects/TaskDetailsModal";
import { useWebSocket } from "@/components/providers/WebSocketProvider";
import ProjectLabelsManager from "@/components/projects/ProjectLabelsManager";

import {
  DndContext,
  closestCorners,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  useDroppable,
  TouchSensor,
  type DragEndEvent,
} from "@dnd-kit/core";

import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";

import { CSS } from "@dnd-kit/utilities";

type User = {
  id: string;
  name: string;
  email: string;
};

type ProjectMember = {
  userId: string;
  role: string;
  user: User;
};

type TaskLabel = {
  id: string;
  name: string;
  color: string;
};

type Project = {
  id: string;
  name: string;
  description: string | null;
  owner: User;
  members: ProjectMember[];
  _count?: {
    tasks: number;
  };
};

type Task = {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: "TODO" | "IN_PROGRESS" | "DONE";
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  startDate: string | null;
  dueDate: string | null;
  createdAt: string;
  assignee: User | null;
  creator: User;
  position: number;
  labels: TaskLabel[];
  _count?: {
    comments: number;
  };
};

const columns = [
  {
    id: "TODO",
    title: "To Do",
    description: "Tasks waiting to be started",
    color: "bg-slate-400",
  },
  {
    id: "IN_PROGRESS",
    title: "In Progress",
    description: "Currently being worked on",
    color: "bg-indigo-500",
  },
  {
    id: "DONE",
    title: "Done",
    description: "Completed tasks",
    color: "bg-emerald-500",
  },
] as const;

const priorityStyles: Record<Task["priority"], string> = {
  LOW: "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
  MEDIUM: "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300",
  HIGH: "bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300",
  URGENT: "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300",
};

const filterSelectClass =
  "w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:bg-slate-800";

function getInitials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function formatDate(date: string) {
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function isOverdue(task: Task) {
  if (!task.dueDate || task.status === "DONE") {
    return false;
  }

  return new Date(task.dueDate).getTime() < Date.now();
}

function SortableTaskCard({
  taskId,
  children,
}: {
  taskId: string;
  children: ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: taskId });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.4 : 1,
      }}
      className="relative"
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        onClick={(event) => event.stopPropagation()}
        aria-label="Drag task"
        className="absolute right-2 top-2 z-10 cursor-grab touch-none rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-indigo-600 active:cursor-grabbing dark:hover:bg-slate-700 dark:hover:text-indigo-400"
      >
        <GripVertical size={18} />
      </button>

      {children}
    </div>
  );
}

function DroppableColumn({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });

  return (
    <div
      ref={setNodeRef}
      className={`min-h-40 rounded-xl transition ${
        isOver ? "bg-indigo-100/50 dark:bg-indigo-950/30" : ""
      }`}
    >
      {children}
    </div>
  );
}

function ProjectPageContent() {
  const params = useParams<{ projectId: string }>();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const projectId = params.projectId;

  useEffect(() => {
    if (!projectId) return;

    fetch(`/api/projects/${projectId}/visit`, {
      method: "POST",
      credentials: "include",
    }).catch((error) => {
      console.error("Failed to record project visit:", error);
    });
  }, [projectId]);

  const { lastEvent, joinProject, leaveProject } = useWebSocket();

  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projectLabels, setProjectLabels] = useState<TaskLabel[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [statusFilter, setStatusFilter] = useState("ALL");
  const [dueDateFilter, setDueDateFilter] = useState("ALL");

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const [memberEmail, setMemberEmail] = useState("");
  const [addingMember, setAddingMember] = useState(false);
  const [removingMemberId, setRemovingMemberId] = useState("");
  const [memberMessage, setMemberMessage] = useState("");
  const [memberError, setMemberError] = useState("");

  const [currentUserId, setCurrentUserId] = useState("");

  const [showEditForm, setShowEditForm] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [savingProject, setSavingProject] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);
  const [projectActionError, setProjectActionError] = useState("");
  const [projectActionMessage, setProjectActionMessage] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [assigneeFilter, setAssigneeFilter] = useState("ALL");
  const [labelFilter, setLabelFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("DEFAULT");

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [updatingTaskId, setUpdatingTaskId] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<Task["priority"]>("MEDIUM");
  const [assigneeId, setAssigneeId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const taskFormRef = useRef<HTMLDivElement>(null);

  const [confirmation, setConfirmation] = useState<{
    type: "delete-project" | "remove-member";
    memberId?: string;
  } | null>(null);

  const availableLabels = projectLabels;

  const activeFilterCount = [
    searchQuery.trim() !== "",
    priorityFilter !== "ALL",
    assigneeFilter !== "ALL",
    labelFilter !== "ALL",
    statusFilter !== "ALL",
    dueDateFilter !== "ALL",
  ].filter(Boolean).length;

  const hasActiveFilters = activeFilterCount > 0;
  const hasActiveOptions = hasActiveFilters || sortBy !== "DEFAULT";

  function clearFilters() {
    setSearchQuery("");
    setPriorityFilter("ALL");
    setAssigneeFilter("ALL");
    setLabelFilter("ALL");
    setStatusFilter("ALL");
    setDueDateFilter("ALL");
    setSortBy("DEFAULT");
  }

  const filteredTasks = tasks.filter((task) => {
    const query = searchQuery.trim().toLowerCase();

    const matchesSearch =
      !query ||
      task.title.toLowerCase().includes(query) ||
      (task.description || "").toLowerCase().includes(query);

    const matchesPriority =
      priorityFilter === "ALL" || task.priority === priorityFilter;

    const matchesStatus =
      statusFilter === "ALL" || task.status === statusFilter;

    const matchesAssignee =
      assigneeFilter === "ALL" ||
      (assigneeFilter === "UNASSIGNED"
        ? !task.assignee
        : task.assignee?.id === assigneeFilter);

    const matchesLabel =
      labelFilter === "ALL" ||
      task.labels.some((label) => label.id === labelFilter);

    const now = new Date();

    const todayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    );

    const tomorrowStart = new Date(todayStart);
    tomorrowStart.setDate(tomorrowStart.getDate() + 1);

    const taskDueDate = task.dueDate ? new Date(task.dueDate) : null;

    let matchesDueDate = true;

    if (dueDateFilter === "OVERDUE") {
      matchesDueDate =
        !!taskDueDate && taskDueDate < now && task.status !== "DONE";
    } else if (dueDateFilter === "TODAY") {
      matchesDueDate =
        !!taskDueDate &&
        taskDueDate >= todayStart &&
        taskDueDate < tomorrowStart;
    } else if (dueDateFilter === "UPCOMING") {
      matchesDueDate = !!taskDueDate && taskDueDate >= tomorrowStart;
    } else if (dueDateFilter === "NO_DATE") {
      matchesDueDate = !taskDueDate;
    }

    return (
      matchesSearch &&
      matchesPriority &&
      matchesStatus &&
      matchesAssignee &&
      matchesLabel &&
      matchesDueDate
    );
  });

  const sortedTasks = [...filteredTasks].sort((a, b) => {
    if (sortBy === "DUE_DATE") {
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;

      return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
    }

    if (sortBy === "PRIORITY") {
      const priorityOrder = {
        URGENT: 4,
        HIGH: 3,
        MEDIUM: 2,
        LOW: 1,
      };

      return priorityOrder[b.priority] - priorityOrder[a.priority];
    }

    if (sortBy === "NEWEST") {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }

    return a.position - b.position;
  });

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 150,
        tolerance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const loadProjectData = useCallback(async () => {
    try {
      const [projectResponse, tasksResponse, userResponse, labelsResponse] =
        await Promise.all([
          fetch(`/api/projects/${projectId}`, {
            credentials: "include",
          }),
          fetch(`/api/tasks?projectId=${projectId}`, {
            credentials: "include",
          }),
          fetch("/api/auth/me", {
            credentials: "include",
          }),
          fetch(`/api/projects/${projectId}/labels`, {
            credentials: "include",
          }),
        ]);

      if (
        projectResponse.status === 401 ||
        tasksResponse.status === 401 ||
        userResponse.status === 401 ||
        labelsResponse.status === 401
      ) {
        router.push("/login");
        return;
      }

      const [projectResult, tasksResult, userResult, labelsResult] =
        await Promise.all([
          projectResponse.json(),
          tasksResponse.json(),
          userResponse.json(),
          labelsResponse.json(),
        ]);

      if (!projectResponse.ok) {
        throw new Error(projectResult.message || "Failed to load project");
      }

      if (!tasksResponse.ok) {
        throw new Error(tasksResult.message || "Failed to load tasks");
      }

      if (!userResponse.ok) {
        throw new Error(
          userResult.message || "Failed to retrieve current user",
        );
      }

      if (!labelsResponse.ok) {
        throw new Error(
          labelsResult.message || "Failed to load project labels",
        );
      }

      setProject(projectResult.project);

      setTasks(
        tasksResult.tasks.map((task: Task) => ({
          ...task,
          position: task.position ?? 0,
          labels: task.labels || [],
        })),
      );

      setProjectLabels(labelsResult.labels || []);
      setCurrentUserId(userResult.user.id);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, [projectId, router]);

  const handleLabelCreated = useCallback((createdLabel: TaskLabel) => {
    setProjectLabels((previous) => {
      if (previous.some((label) => label.id === createdLabel.id)) {
        return previous;
      }

      return [...previous, createdLabel].sort((a, b) =>
        a.name.localeCompare(b.name),
      );
    });
  }, []);

  const handleLabelUpdated = useCallback((updatedLabel: TaskLabel) => {
    setProjectLabels((previous) =>
      previous.map((label) =>
        label.id === updatedLabel.id
          ? {
              ...label,
              name: updatedLabel.name,
              color: updatedLabel.color,
            }
          : label,
      ),
    );

    setTasks((previousTasks) =>
      previousTasks.map((task) => ({
        ...task,
        labels: task.labels.map((label) =>
          label.id === updatedLabel.id
            ? {
                ...label,
                name: updatedLabel.name,
                color: updatedLabel.color,
              }
            : label,
        ),
      })),
    );
  }, []);

  const handleLabelDeleted = useCallback((deletedLabel: TaskLabel) => {
    setProjectLabels((previous) =>
      previous.filter((label) => label.id !== deletedLabel.id),
    );

    setTasks((previousTasks) =>
      previousTasks.map((task) => ({
        ...task,
        labels: task.labels.filter((label) => label.id !== deletedLabel.id),
      })),
    );

    setLabelFilter((previous) =>
      previous === deletedLabel.id ? "ALL" : previous,
    );
  }, []);

  useEffect(() => {
    loadProjectData();
  }, [loadProjectData]);

  useEffect(() => {
    joinProject(projectId);

    return () => {
      leaveProject(projectId);
    };
  }, [projectId, joinProject, leaveProject]);

  useEffect(() => {
    const taskId = new URLSearchParams(window.location.search).get("taskId");

    if (!taskId || tasks.length === 0) return;

    if (tasks.some((task) => task.id === taskId)) {
      setSelectedTaskId(taskId);
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [tasks]);

  useEffect(() => {
    if (!lastEvent) return;

    const projectEvents = [
      "PROJECT_UPDATED",
      "TASK_CREATED",
      "TASK_UPDATED",
      "TASK_MOVED",
      "TASK_ACTIVITY_CREATED",
      "NEW_COMMENT",
      "MEMBER_ADDED",
      "MEMBER_REMOVED",
      "LABEL_CREATED",
      "LABEL_UPDATED",
      "LABEL_DELETED",
      "ATTACHMENT_CREATED",
      "ATTACHMENT_DELETED",
    ];

    if (lastEvent.type === "PROJECT_DELETED") {
      if (lastEvent.projectId === projectId) {
        router.push("/dashboard");
      }
      return;
    }

    if (lastEvent.type === "TASK_DELETED") {
      if (lastEvent.projectId === projectId) {
        setTasks((previousTasks) =>
          previousTasks.filter((task) => task.id !== lastEvent.taskId),
        );
      }
      return;
    }

    if (projectEvents.includes(lastEvent.type)) {
      loadProjectData();
    }
  }, [lastEvent, projectId, loadProjectData, router]);

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;

    if (!over || active.id === over.id) return;

    const draggedTask = tasks.find((task) => task.id === String(active.id));

    if (!draggedTask) return;

    const targetColumn = columns.find(
      (column) => column.id === String(over.id),
    );

    const targetTask = tasks.find((task) => task.id === String(over.id));

    const newStatus = targetColumn?.id ?? targetTask?.status;

    if (!newStatus) return;

    const destinationTasks = tasks
      .filter((task) => task.status === newStatus && task.id !== draggedTask.id)
      .sort((a, b) => a.position - b.position);

    let newPosition = destinationTasks.length;

    if (targetTask) {
      const targetIndex = destinationTasks.findIndex(
        (task) => task.id === targetTask.id,
      );

      if (targetIndex !== -1) {
        newPosition = targetIndex;
      }
    }

    if (
      newStatus === draggedTask.status &&
      newPosition === draggedTask.position
    ) {
      return;
    }

    handleStatusChange(draggedTask.id, newStatus, newPosition);
  }

  async function handleCreateTask(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setCreating(true);
    setError("");

    try {
      const response = await fetch("/api/tasks", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          projectId,
          title,
          description: description || null,
          priority,
          assigneeId: assigneeId || null,
          dueDate: dueDate ? new Date(dueDate).toISOString() : null,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to create task");
      }

      const newTask = result.task;

      if (!newTask) {
        throw new Error(
          "Task was created but the server returned no task data.",
        );
      }

      setTasks((currentTasks) => [
        {
          ...newTask,
          labels: newTask.labels ?? [],
          position: newTask.position ?? 0,
        },
        ...currentTasks,
      ]);

      setProject((current) =>
        current
          ? {
              ...current,
              _count: {
                tasks: (current._count?.tasks ?? tasks.length) + 1,
              },
            }
          : current,
      );

      setTitle("");
      setDescription("");
      setPriority("MEDIUM");
      setAssigneeId("");
      setDueDate("");
      setShowCreateForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create task");
    } finally {
      setCreating(false);
    }
  }

  async function handleStatusChange(
    taskId: string,
    status: Task["status"],
    position?: number,
  ) {
    const previousTask = tasks.find((task) => task.id === taskId);

    if (!previousTask) return;

    setUpdatingTaskId(taskId);
    setError("");

    setTasks((currentTasks) =>
      currentTasks.map((task) =>
        task.id === taskId
          ? {
              ...task,
              status,
              ...(position !== undefined ? { position } : {}),
            }
          : task,
      ),
    );

    try {
      const response = await fetch(`/api/tasks/${taskId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          status,
          ...(position !== undefined ? { position } : {}),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to update task");
      }

      if (result.task) {
        setTasks((currentTasks) =>
          currentTasks.map((task) =>
            task.id === taskId
              ? {
                  ...task,
                  ...result.task,
                  labels: result.task.labels ?? task.labels,
                }
              : task,
          ),
        );
      }
    } catch (err) {
      setTasks((currentTasks) =>
        currentTasks.map((task) => (task.id === taskId ? previousTask : task)),
      );

      setError(err instanceof Error ? err.message : "Failed to update task");
    } finally {
      setUpdatingTaskId("");
    }
  }

  async function handleAddMember(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setAddingMember(true);
    setMemberError("");
    setMemberMessage("");

    try {
      const response = await fetch(`/api/projects/${projectId}/members`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ email: memberEmail }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to add member");
      }

      const newMember = result.member;

      if (newMember) {
        setProject((current) =>
          current
            ? {
                ...current,
                members: [
                  ...current.members.filter(
                    (member) => member.userId !== newMember.userId,
                  ),
                  newMember,
                ],
              }
            : current,
        );
      }

      setMemberEmail("");
      setMemberMessage("Member added successfully!");
    } catch (err) {
      setMemberError(
        err instanceof Error ? err.message : "Failed to add member",
      );
    } finally {
      setAddingMember(false);
    }
  }

  async function handleRemoveMember(memberId: string) {
    setRemovingMemberId(memberId);
    setMemberError("");
    setMemberMessage("");

    const previousMembers = project?.members ?? [];

    setProject((current) =>
      current
        ? {
            ...current,
            members: current.members.filter(
              (member) => member.userId !== memberId,
            ),
          }
        : current,
    );

    try {
      const response = await fetch(`/api/projects/${projectId}/members`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ memberId }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to remove member");
      }

      setMemberMessage("Member removed successfully!");
    } catch (err) {
      setProject((current) =>
        current ? { ...current, members: previousMembers } : current,
      );

      setMemberError(
        err instanceof Error ? err.message : "Failed to remove member",
      );
    } finally {
      setRemovingMemberId("");
    }
  }
  async function handleUpdateProject(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setSavingProject(true);
    setProjectActionError("");
    setProjectActionMessage("");

    const previousProject = project;

    setProject((current) =>
      current
        ? {
            ...current,
            name: editName,
            description: editDescription || null,
          }
        : current,
    );

    try {
      const response = await fetch(`/api/projects/${projectId}`, {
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

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to update project");
      }

      setProject(data.project);
      setShowEditForm(false);
      setProjectActionMessage("Project updated successfully!");
    } catch (err) {
      setProject(previousProject);

      setProjectActionError(
        err instanceof Error ? err.message : "Failed to update project",
      );
    } finally {
      setSavingProject(false);
    }
  }

  async function handleDeleteProject() {
    setDeletingProject(true);
    setProjectActionError("");

    try {
      const response = await fetch(`/api/projects/${projectId}`, {
        method: "DELETE",
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to delete project");
      }

      router.push("/dashboard");
    } catch (err) {
      setProjectActionError(
        err instanceof Error ? err.message : "Failed to delete project",
      );

      setDeletingProject(false);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--background)]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600 dark:border-slate-700 dark:border-t-indigo-400" />
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Loading your project...
          </p>
        </div>
      </main>
    );
  }

  if (!project) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--background)]">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-950/40">
          <FolderOpen
            size={34}
            className="text-indigo-600 dark:text-indigo-400"
          />
        </div>

        <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100">
          Project not found
        </h1>

        <p className="text-sm text-slate-500 dark:text-slate-400">
          {error ||
            "This project may have been deleted or you don't have access."}
        </p>

        <button
          onClick={() => router.push("/dashboard")}
          className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700"
        >
          Back to Dashboard
        </button>
      </main>
    );
  }

  const completedTasks = tasks.filter((task) => task.status === "DONE").length;

  const progress =
    tasks.length > 0 ? Math.round((completedTasks / tasks.length) * 100) : 0;

  return (
    <main className="min-h-screen bg-[var(--background)] text-[var(--foreground)] transition-colors duration-200">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between px-3 sm:px-8">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center">
              <Image src="/favicon.svg" alt="Workify" width={28} height={28} />
            </div>

            <span className="translate-y-0.5 text-xl font-bold leading-none tracking-tight text-[#202C45] dark:text-slate-100">
              Workify
            </span>
          </Link>

          <div className="flex items-center gap-1.5 sm:gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              title={
                theme === "dark"
                  ? "Switch to light mode"
                  : "Switch to dark mode"
              }
              aria-label={
                theme === "dark"
                  ? "Switch to light mode"
                  : "Switch to dark mode"
              }
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] transition hover:border-indigo-500/50 hover:bg-indigo-500/10 hover:text-indigo-500"
            >
              {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
            </button>

            <button
              onClick={() => router.push("/dashboard")}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              Dashboard
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1600px] px-5 py-8 sm:px-8">
        <section className="mb-8">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
            <div className="min-w-0">
              <div className="mb-3 flex items-center gap-2">
                <span className="rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-300">
                  PROJECT WORKSPACE
                </span>
              </div>

              <h1 className="break-words text-3xl font-bold tracking-tight text-[#202C45] dark:text-slate-100 sm:text-4xl">
                {project.name}
              </h1>

              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">
                {project.description ||
                  "Keep your team organized and your work moving forward."}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-3">
              {currentUserId === project.owner?.id && (
                <>
                  <button
                    onClick={() => {
                      setEditName(project.name);
                      setEditDescription(project.description || "");
                      setProjectActionError("");
                      setShowEditForm(!showEditForm);
                    }}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    Edit project
                  </button>

                  <button
                    onClick={() => setConfirmation({ type: "delete-project" })}
                    disabled={deletingProject}
                    className="rounded-xl border border-red-200 bg-white px-4 py-3 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    {deletingProject ? "Deleting..." : "Delete"}
                  </button>
                </>
              )}

              <Link
                href={`/projects/${projectId}/timeline`}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-300"
              >
                <CalendarRange size={18} />
                Timeline
              </Link>

              <button
                onClick={() => {
                  if (!showCreateForm) {
                    setShowCreateForm(true);

                    setTimeout(() => {
                      taskFormRef.current?.scrollIntoView({
                        behavior: "smooth",
                        block: "center",
                      });
                    }, 100);
                  } else {
                    setShowCreateForm(false);
                  }
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700"
              >
                <Plus size={19} />
                {showCreateForm ? "Close form" : "Add task"}
              </button>
            </div>
          </div>
        </section>

        {showEditForm && (
          <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">
              Edit project
            </h2>

            <form onSubmit={handleUpdateProject} className="mt-5 space-y-4">
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Project name
                </label>

                <input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  minLength={2}
                  maxLength={100}
                  required
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Description
                </label>

                <textarea
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  maxLength={500}
                  rows={3}
                  className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              {projectActionError && (
                <p className="text-sm text-red-600 dark:text-red-400">
                  {projectActionError}
                </p>
              )}

              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={savingProject}
                  className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {savingProject ? "Saving..." : "Save changes"}
                </button>

                <button
                  type="button"
                  onClick={() => setShowEditForm(false)}
                  className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        )}

        {projectActionMessage && (
          <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
            {projectActionMessage}
          </div>
        )}

        {projectActionError && !showEditForm && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
            {projectActionError}
          </div>
        )}

        <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                Total tasks
              </p>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400">
                <ClipboardList size={19} />
              </span>
            </div>

            <p className="mt-3 text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100">
              {tasks.length}
            </p>

            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
              Tasks in this project
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                Completed
              </p>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                <CheckCircle2 size={19} />
              </span>
            </div>

            <p className="mt-3 text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100">
              {completedTasks}
            </p>

            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
              Tasks successfully finished
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                Progress
              </p>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                <TrendingUp size={19} />
              </span>
            </div>

            <p className="mt-3 text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100">
              {progress}%
            </p>

            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        </section>

        <section className="mb-8 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold text-slate-800 dark:text-slate-100">
                Team members
              </h2>
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                People collaborating on this project
              </p>
            </div>

            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              {project.members.length} members
            </span>
          </div>

          {currentUserId === project.owner.id && (
            <form
              onSubmit={handleAddMember}
              className="mt-5 flex flex-col gap-3 sm:flex-row"
            >
              <input
                type="email"
                placeholder="Enter member's email address"
                value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
                required
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
              />

              <button
                type="submit"
                disabled={addingMember}
                className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
              >
                {addingMember ? (
                  "Adding..."
                ) : (
                  <span className="flex items-center justify-center gap-2">
                    <Plus size={17} />
                    Add member
                  </span>
                )}
              </button>
            </form>
          )}

          {memberError && (
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-950/30 dark:text-red-400">
              {memberError}
            </p>
          )}

          {memberMessage && (
            <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
              {memberMessage}
            </p>
          )}

          <div className="mt-5 space-y-3">
            {project.members.map((member, index) => (
              <div
                key={member.userId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      index % 4 === 0
                        ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                        : index % 4 === 1
                          ? "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                          : index % 4 === 2
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                            : "bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300"
                    }`}
                  >
                    {getInitials(member.user.name)}
                  </div>

                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-700 dark:text-slate-200">
                      {member.user.name}
                      {member.userId === currentUserId && " (You)"}
                    </p>

                    <p className="truncate text-xs text-slate-400 dark:text-slate-500">
                      {member.user.email}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                      member.role === "OWNER"
                        ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                        : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {member.role === "OWNER" ? "Owner" : "Member"}
                  </span>

                  {currentUserId === project.owner.id &&
                    member.role !== "OWNER" && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmation({
                            type: "remove-member",
                            memberId: member.userId,
                          })
                        }
                        disabled={removingMemberId === member.userId}
                        className="rounded-lg px-2 py-1 text-xs font-semibold text-red-500 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-50 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                      >
                        {removingMemberId === member.userId
                          ? "Removing..."
                          : "Remove"}
                      </button>
                    )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {error && (
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        <ProjectLabelsManager
          projectId={projectId}
          onLabelCreated={handleLabelCreated}
          onLabelUpdated={handleLabelUpdated}
          onLabelDeleted={handleLabelDeleted}
        />

        {showCreateForm && (
          <section
            ref={taskFormRef}
            className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-7"
          >
            <div className="mb-6">
              <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">
                Create a new task
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Add a task and assign it to someone on your team.
              </p>
            </div>

            <form onSubmit={handleCreateTask} className="space-y-5">
              <div>
                <label
                  htmlFor="task-title"
                  className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  Task title
                </label>

                <input
                  id="task-title"
                  type="text"
                  placeholder="What needs to be done?"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  minLength={2}
                  maxLength={150}
                  required
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
                />
              </div>

              <div>
                <label
                  htmlFor="task-description"
                  className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  Description
                </label>

                <textarea
                  id="task-description"
                  placeholder="Add more details about this task..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={2000}
                  rows={3}
                  className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="task-priority"
                    className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Priority
                  </label>

                  <select
                    id="task-priority"
                    value={priority}
                    onChange={(e) =>
                      setPriority(e.target.value as Task["priority"])
                    }
                    className={filterSelectClass}
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="task-assignee"
                    className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Assign to
                  </label>

                  <select
                    id="task-assignee"
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                    className={filterSelectClass}
                  >
                    <option value="">Unassigned</option>

                    {project.members.map((member) => (
                      <option key={member.userId} value={member.userId}>
                        {member.user.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="task-due-date"
                    className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Due date
                  </label>

                  <input
                    id="task-due-date"
                    type="datetime-local"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className={filterSelectClass}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-5 dark:border-slate-700">
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {creating ? "Creating task..." : "Create task"}
                </button>

                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="rounded-xl border border-slate-200 px-6 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        )}

        <section>
          <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">
                Project board
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Organize and track your team's tasks.
              </p>
            </div>

            <p className="text-xs font-medium text-slate-400 dark:text-slate-500">
              {filteredTasks.length} of {tasks.length} tasks
            </p>
          </div>

          <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
              <input
                type="text"
                placeholder="Search tasks by title or description..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="col-span-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:bg-slate-800"
              />

              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className={filterSelectClass}
              >
                <option value="ALL">All priorities</option>
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className={filterSelectClass}
              >
                <option value="ALL">All statuses</option>
                <option value="TODO">To Do</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="DONE">Done</option>
              </select>

              <select
                value={assigneeFilter}
                onChange={(e) => setAssigneeFilter(e.target.value)}
                className={filterSelectClass}
              >
                <option value="ALL">All assignees</option>
                <option value="UNASSIGNED">Unassigned</option>

                {project.members.map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {member.user.name}
                  </option>
                ))}
              </select>

              <select
                value={labelFilter}
                onChange={(e) => setLabelFilter(e.target.value)}
                className={filterSelectClass}
              >
                <option value="ALL">All labels</option>

                {availableLabels.map((label) => (
                  <option key={label.id} value={label.id}>
                    {label.name}
                  </option>
                ))}
              </select>

              <select
                value={dueDateFilter}
                onChange={(e) => setDueDateFilter(e.target.value)}
                className={filterSelectClass}
              >
                <option value="ALL">All due dates</option>
                <option value="OVERDUE">Overdue</option>
                <option value="TODAY">Due today</option>
                <option value="UPCOMING">Upcoming</option>
                <option value="NO_DATE">No due date</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className={filterSelectClass}
              >
                <option value="DEFAULT">Default order</option>
                <option value="DUE_DATE">Due date</option>
                <option value="PRIORITY">Priority</option>
                <option value="NEWEST">Newest first</option>
              </select>
            </div>

            {hasActiveOptions && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-700">
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  Showing {filteredTasks.length} of {tasks.length} tasks
                </p>

                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-xs font-semibold text-indigo-600 transition hover:text-indigo-800 dark:text-indigo-400 dark:hover:text-indigo-300"
                >
                  Clear all filters
                </button>
              </div>
            )}

            {!hasActiveOptions && (
              <p className="mt-3 text-xs text-slate-400 dark:text-slate-500">
                Showing all {tasks.length} tasks
              </p>
            )}
          </div>

          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragEnd={handleDragEnd}
          >
            <div className="flex items-start gap-4 overflow-x-auto pb-4 snap-x snap-mandatory lg:grid lg:grid-cols-3 lg:gap-5 lg:overflow-visible lg:pb-0">
              {columns.map((column) => {
                const columnTasks = sortedTasks.filter(
                  (task) => task.status === column.id,
                );

                return (
                  <div
                    key={column.id}
                    className="w-[85vw] max-w-[360px] shrink-0 snap-start rounded-2xl border border-slate-200/80 bg-slate-100 p-3 dark:border-slate-700 dark:bg-slate-800 sm:w-[360px] sm:p-4 lg:w-auto lg:max-w-none lg:shrink"
                  >
                    <div className="mb-4 flex items-center justify-between px-1">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${column.color}`}
                        />

                        <h3 className="font-bold text-slate-800 dark:text-slate-100">
                          {column.title}
                        </h3>

                        <span className="rounded-md bg-white px-2 py-0.5 text-xs font-semibold text-slate-500 dark:bg-slate-700 dark:text-slate-300">
                          {columnTasks.length}
                        </span>
                      </div>

                      <span className="hidden text-xs text-slate-400 dark:text-slate-500 xl:block">
                        {column.description}
                      </span>
                    </div>

                    <DroppableColumn id={column.id}>
                      <SortableContext
                        items={columnTasks.map((task) => task.id)}
                        strategy={verticalListSortingStrategy}
                      >
                        <div className="min-h-40 space-y-3">
                          {columnTasks.map((task) => (
                            <SortableTaskCard key={task.id} taskId={task.id}>
                              <article
                                role="button"
                                tabIndex={0}
                                onClick={() => setSelectedTaskId(task.id)}
                                onKeyDown={(event) => {
                                  if (
                                    event.key === "Enter" ||
                                    event.key === " "
                                  ) {
                                    event.preventDefault();
                                    setSelectedTaskId(task.id);
                                  }
                                }}
                                className={`cursor-pointer rounded-xl border p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                                  isOverdue(task)
                                    ? "border-red-300 bg-red-50/50 hover:border-red-400 dark:border-red-900 dark:bg-red-950/30 dark:hover:border-red-700"
                                    : "border-slate-200/80 bg-white hover:border-indigo-200 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-indigo-500"
                                }`}
                              >
                                <div className="mb-3 flex items-start justify-between gap-3">
                                  <div className="flex min-w-0 flex-col gap-2">
                                    <span
                                      className={`w-fit rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${priorityStyles[task.priority]}`}
                                    >
                                      {task.priority}
                                    </span>

                                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                      Created {formatDate(task.createdAt)}
                                    </span>
                                  </div>
                                </div>

                                <h4 className="break-words text-sm font-bold leading-5 text-slate-800 dark:text-slate-100">
                                  {task.title}
                                </h4>

                                {task.labels && task.labels.length > 0 && (
                                  <div className="mt-3 flex flex-wrap gap-2">
                                    {task.labels.map((label) => (
                                      <span
                                        key={label.id}
                                        className="rounded-full px-2.5 py-1 text-[10px] font-semibold"
                                        style={{
                                          backgroundColor: `${label.color}20`,
                                          color: label.color,
                                          border: `1px solid ${label.color}40`,
                                        }}
                                      >
                                        {label.name}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                {task.description && (
                                  <p className="mt-2 line-clamp-3 break-words text-xs leading-5 text-slate-500 dark:text-slate-400">
                                    {task.description}
                                  </p>
                                )}

                                <div className="mt-4 flex flex-wrap items-center gap-2">
                                  {task.assignee ? (
                                    <div className="flex items-center gap-2">
                                      <div className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                                        {getInitials(task.assignee.name)}
                                      </div>

                                      <span className="max-w-32 truncate text-xs font-medium text-slate-500 dark:text-slate-400">
                                        {task.assignee.name}
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="text-xs text-slate-400 dark:text-slate-500">
                                      Unassigned
                                    </span>
                                  )}
                                </div>

                                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-700">
                                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 dark:text-slate-500">
                                    {task._count && (
                                      <span className="flex items-center gap-1">
                                        <MessageSquare size={14} />
                                        {task._count.comments}
                                      </span>
                                    )}

                                    {task.dueDate && (
                                      <span
                                        className={`flex items-center gap-1 ${
                                          isOverdue(task)
                                            ? "font-semibold text-red-600 dark:text-red-400"
                                            : "text-slate-400 dark:text-slate-500"
                                        }`}
                                      >
                                        <Clock3 size={14} />

                                        {isOverdue(task)
                                          ? `Overdue · ${formatDate(task.dueDate)}`
                                          : formatDate(task.dueDate)}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="mt-3">
                                  <label
                                    htmlFor={`status-${task.id}`}
                                    className="sr-only"
                                  >
                                    Change task status
                                  </label>

                                  <select
                                    id={`status-${task.id}`}
                                    value={task.status}
                                    disabled={updatingTaskId === task.id}
                                    onClick={(event) => event.stopPropagation()}
                                    onKeyDown={(event) =>
                                      event.stopPropagation()
                                    }
                                    onChange={(e) =>
                                      handleStatusChange(
                                        task.id,
                                        e.target.value as Task["status"],
                                      )
                                    }
                                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/10 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                  >
                                    <option value="TODO">Move to: To Do</option>
                                    <option value="IN_PROGRESS">
                                      Move to: In Progress
                                    </option>
                                    <option value="DONE">Move to: Done</option>
                                  </select>
                                </div>
                              </article>
                            </SortableTaskCard>
                          ))}

                          {columnTasks.length === 0 && (
                            <div className="flex min-h-36 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white/50 px-4 text-center dark:border-slate-600 dark:bg-slate-900/40">
                              <ClipboardList
                                size={28}
                                className="mb-2 text-slate-300 dark:text-slate-600"
                              />

                              <p className="text-xs font-semibold text-slate-400 dark:text-slate-500">
                                {hasActiveFilters
                                  ? "No matching tasks"
                                  : "No tasks here yet"}
                              </p>

                              <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                                {hasActiveFilters
                                  ? "Try changing or clearing your filters."
                                  : "Tasks will appear in this column."}
                              </p>

                              {hasActiveFilters && (
                                <button
                                  type="button"
                                  onClick={clearFilters}
                                  className="mt-3 text-xs font-semibold text-indigo-600 hover:text-indigo-800 dark:text-indigo-400 dark:hover:text-indigo-300"
                                >
                                  Clear filters
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </SortableContext>
                    </DroppableColumn>
                  </div>
                );
              })}
            </div>
          </DndContext>
        </section>
      </div>

      {selectedTaskId && (
        <TaskDetailsModal
          taskId={selectedTaskId}
          onClose={() => setSelectedTaskId(null)}
          onUpdated={(updatedTask) => {
            setTasks((currentTasks) =>
              currentTasks.map((task) =>
                task.id === updatedTask.id
                  ? {
                      ...task,
                      title: updatedTask.title,
                      description: updatedTask.description,
                      status: updatedTask.status,
                      priority: updatedTask.priority,
                      startDate: updatedTask.startDate,
                      dueDate: updatedTask.dueDate,
                      assignee: updatedTask.assignee,
                    }
                  : task,
              ),
            );
          }}
          onDeleted={(deletedTaskId) => {
            setTasks((current) =>
              current.filter((task) => task.id !== deletedTaskId),
            );
          }}
        />
      )}

      {confirmation && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirmation-title"
            aria-describedby="confirmation-description"
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="p-6">
              <div className="flex items-start justify-between">
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-xl ${
                    confirmation.type === "delete-project"
                      ? "bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400"
                      : "bg-orange-50 text-orange-600 dark:bg-orange-950/40 dark:text-orange-400"
                  }`}
                >
                  {confirmation.type === "delete-project" ? (
                    <Trash2 size={23} />
                  ) : (
                    <UserMinus size={23} />
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setConfirmation(null)}
                  className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  aria-label="Close dialog"
                >
                  <X size={19} />
                </button>
              </div>

              <h2
                id="confirmation-title"
                className="mt-5 text-lg font-bold text-slate-900 dark:text-white"
              >
                {confirmation.type === "delete-project"
                  ? "Delete this project?"
                  : "Remove this team member?"}
              </h2>

              <p
                id="confirmation-description"
                className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400"
              >
                {confirmation.type === "delete-project"
                  ? "This will permanently delete the project and its associated tasks and data. This action cannot be undone."
                  : "This person will lose access to this project and its workspace. You can invite them again later."}
              </p>
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-slate-50/80 px-6 py-4 dark:border-slate-800 dark:bg-slate-800/40 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setConfirmation(null)}
                disabled={deletingProject || !!removingMemberId}
                className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={deletingProject || !!removingMemberId}
                onClick={async () => {
                  const action = confirmation;

                  if (!action) return;

                  if (action.type === "delete-project") {
                    await handleDeleteProject();
                  } else if (action.memberId) {
                    await handleRemoveMember(action.memberId);
                  }

                  setConfirmation(null);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {deletingProject || removingMemberId ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    Processing...
                  </>
                ) : confirmation.type === "delete-project" ? (
                  <>
                    <Trash2 size={16} />
                    Delete project
                  </>
                ) : (
                  <>
                    <UserMinus size={16} />
                    Remove member
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default function ProjectPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[var(--background)]">
          <div className="flex flex-col items-center gap-3">
            <div className="h-9 w-9 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600 dark:border-slate-700 dark:border-t-indigo-400" />

            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Loading your project...
            </p>
          </div>
        </main>
      }
    >
      <ProjectPageContent />
    </Suspense>
  );
}
