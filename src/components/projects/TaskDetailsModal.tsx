"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Download,
  File,
  FileImage,
  FileSpreadsheet,
  FileText,
  Loader2,
  MessageCircle,
  Paperclip,
  Plus,
  Tag,
  Trash2,
  UploadCloud,
  UserRound,
  X,
  Activity,
} from "lucide-react";

import { useWebSocket } from "@/components/providers/WebSocketProvider";

type User = {
  id: string;
  name: string;
  email: string;
  image?: string | null;
};

type Comment = {
  id: string;
  content: string;
  createdAt: string;
  user: User;
};

type Label = {
  id: string;
  name: string;
  color: string;
  projectId: string;
};

type Task = {
  id: string;
  title: string;
  description: string | null;
  status: "TODO" | "IN_PROGRESS" | "DONE";
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  dueDate: string | null;
  createdAt: string;
  assignee: User | null;
  creator: User;
  project: {
    id: string;
    name: string;
  };
};

type TaskDetailsModalProps = {
  taskId: string;
  onClose: () => void;
  onDeleted?: (taskId: string) => void;
  onUpdated?: (task: Task) => void;
};

type Attachment = {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  downloadUrl: string | null;
  uploadedBy: User | null;
  canDelete?: boolean;
};

type TaskActivity = {
  id: string;
  action: string;
  details: Record<string, unknown> | null;
  createdAt: string;
  user: User | null;
};

const priorityStyles: Record<string, string> = {
  LOW: "bg-slate-100 text-slate-600",
  MEDIUM: "bg-blue-50 text-blue-700",
  HIGH: "bg-orange-50 text-orange-700",
  URGENT: "bg-red-50 text-red-700",
};

const statusLabels: Record<string, string> = {
  TODO: "To Do",
  IN_PROGRESS: "In Progress",
  DONE: "Done",
};

const labelColors = [
  "#EF4444",
  "#F97316",
  "#EAB308",
  "#22C55E",
  "#14B8A6",
  "#3B82F6",
  "#6366F1",
  "#A855F7",
  "#EC4899",
  "#64748B",
];

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-50";

export default function TaskDetailsModal({
  taskId,
  onClose,
  onDeleted,
  onUpdated,
}: TaskDetailsModalProps) {
  const router = useRouter();
  const { lastEvent } = useWebSocket();

  const [task, setTask] = useState<Task | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [members, setMembers] = useState<User[]>([]);

  const [labels, setLabels] = useState<Label[]>([]);
  const [taskLabels, setTaskLabels] = useState<Label[]>([]);
  const [selectedLabelId, setSelectedLabelId] = useState("");
  const [newLabelName, setNewLabelName] = useState("");
  const [newLabelColor, setNewLabelColor] = useState("#6366F1");
  const [showCreateLabel, setShowCreateLabel] = useState(false);
  const [labelLoading, setLabelLoading] = useState(false);
  const [labelError, setLabelError] = useState("");
  const [labelSuccess, setLabelSuccess] = useState("");

  const [commentText, setCommentText] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);

  const [error, setError] = useState("");
  const [commentError, setCommentError] = useState("");
  const [editError, setEditError] = useState("");

  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editStatus, setEditStatus] = useState<Task["status"]>("TODO");
  const [editPriority, setEditPriority] = useState<Task["priority"]>("MEDIUM");
  const [editAssigneeId, setEditAssigneeId] = useState("");
  const [editDueDate, setEditDueDate] = useState("");

  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [attachmentError, setAttachmentError] = useState("");
  const [attachmentSuccess, setAttachmentSuccess] = useState("");
  const [deletingAttachmentId, setDeletingAttachmentId] = useState("");
  const [attachmentToDelete, setAttachmentToDelete] =
    useState<Attachment | null>(null);

  const [activities, setActivities] = useState<TaskActivity[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState("");
  const [activeTab, setActiveTab] = useState<"details" | "activity">("details");

  function populateEditForm(currentTask: Task) {
    setEditTitle(currentTask.title);
    setEditDescription(currentTask.description || "");
    setEditStatus(currentTask.status);
    setEditPriority(currentTask.priority);
    setEditAssigneeId(currentTask.assignee?.id || "");

    setEditDueDate(
      currentTask.dueDate
        ? new Date(
            new Date(currentTask.dueDate).getTime() -
              new Date(currentTask.dueDate).getTimezoneOffset() * 60000,
          )
            .toISOString()
            .slice(0, 16)
        : "",
    );
  }

  function formatFileSize(bytes: number) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;

    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function getFileIcon(mimeType: string) {
    if (mimeType.startsWith("image/")) {
      return <FileImage className="h-5 w-5" />;
    }

    if (mimeType.includes("spreadsheet") || mimeType.includes("excel")) {
      return <FileSpreadsheet className="h-5 w-5" />;
    }

    if (
      mimeType.includes("pdf") ||
      mimeType.includes("word") ||
      mimeType === "text/plain"
    ) {
      return <FileText className="h-5 w-5" />;
    }

    return <File className="h-5 w-5" />;
  }

  async function refreshAttachments() {
    try {
      const response = await fetch(`/api/tasks/${taskId}/attachments`, {
        credentials: "include",
      });

      if (!response.ok) return;

      const data = await response.json();
      setAttachments(data.attachments || []);
    } catch (err) {
      console.error("Failed to refresh attachments:", err);
    }
  }

  useEffect(() => {
    let active = true;

    async function initialize() {
      setLoading(true);
      setError("");
      setCommentError("");
      setLabelError("");

      try {
        const taskResponse = await fetch(`/api/tasks/${taskId}`, {
          credentials: "include",
        });

        if (taskResponse.status === 401) {
          router.push("/login");
          return;
        }

        const taskData = await taskResponse.json();

        if (!taskResponse.ok) {
          throw new Error(taskData.message || "Failed to load task.");
        }

        if (!active) return;

        const currentTask: Task = taskData.task;

        setTask(currentTask);
        populateEditForm(currentTask);

        const [
          commentsResponse,
          membersResponse,
          labelsResponse,
          taskLabelsResponse,
        ] = await Promise.all([
          fetch(`/api/tasks/${taskId}/comments`, {
            credentials: "include",
          }),
          fetch(`/api/projects/${currentTask.project.id}/members`, {
            credentials: "include",
          }),
          fetch(`/api/projects/${currentTask.project.id}/labels`, {
            credentials: "include",
          }),
          fetch(`/api/tasks/${taskId}/labels`, {
            credentials: "include",
          }),
        ]);

        if (!active) return;

        if (
          [
            commentsResponse,
            membersResponse,
            labelsResponse,
            taskLabelsResponse,
          ].some((response) => response.status === 401)
        ) {
          router.push("/login");
          return;
        }

        const [commentsData, membersData, labelsData, taskLabelsData] =
          await Promise.all([
            commentsResponse.json(),
            membersResponse.json(),
            labelsResponse.json(),
            taskLabelsResponse.json(),
          ]);

        if (!commentsResponse.ok) {
          throw new Error(commentsData.message || "Failed to load comments.");
        }

        if (!membersResponse.ok) {
          throw new Error(membersData.message || "Failed to load members.");
        }

        if (!labelsResponse.ok) {
          throw new Error(
            labelsData.message || "Failed to load project labels.",
          );
        }

        if (!taskLabelsResponse.ok) {
          throw new Error(
            taskLabelsData.message || "Failed to load task labels.",
          );
        }

        setComments(commentsData.comments || []);

        const projectMembers = Array.isArray(membersData.members)
          ? membersData.members.map(
              (member: {
                user?: User;
                userId?: string;
                name?: string;
                email?: string;
              }) =>
                member.user || {
                  id: member.userId || "",
                  name: member.name || "",
                  email: member.email,
                },
            )
          : [];

        setMembers(projectMembers);
        setLabels(labelsData.labels || []);
        setTaskLabels(taskLabelsData.labels || []);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Something went wrong.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    initialize();

    return () => {
      active = false;
    };
  }, [taskId, router]);

  useEffect(() => {
    let active = true;

    async function loadAttachments() {
      try {
        const response = await fetch(`/api/tasks/${taskId}/attachments`, {
          credentials: "include",
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Failed to load attachments.");
        }

        if (active) {
          setAttachments(data.attachments || []);
        }
      } catch (err) {
        if (active) {
          setAttachmentError(
            err instanceof Error ? err.message : "Could not load attachments.",
          );
        }
      }
    }

    loadAttachments();

    return () => {
      active = false;
    };
  }, [taskId]);

  async function refreshActivities() {
    try {
      const response = await fetch(`/api/tasks/${taskId}/activities`, {
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to load activity.");
      }

      setActivities(data.activities || []);
      setActivityError("");
    } catch (err) {
      setActivityError(
        err instanceof Error ? err.message : "Could not load activity.",
      );
    }
  }

  function displayActivityValue(value: unknown): string {
    if (value === null || value === undefined || value === "") {
      return "None";
    }

    if (typeof value === "string") {
      return value;
    }

    if (typeof value === "object") {
      return JSON.stringify(value);
    }

    return String(value);
  }

  function getActivityDescription(activity: TaskActivity): string {
    const details = activity.details || {};

    function getChange(key: string): string | null {
      const value = details[key];

      if (
        value &&
        typeof value === "object" &&
        "from" in value &&
        "to" in value
      ) {
        const change = value as { from: unknown; to: unknown };

        return `${displayActivityValue(change.from)} → ${displayActivityValue(change.to)}`;
      }

      return null;
    }

    switch (activity.action) {
      case "TASK_CREATED":
        return "Created this task.";

      case "TASK_UPDATED": {
        const changes: string[] = [];

        if (getChange("title")) changes.push("updated the title");
        if (getChange("description")) changes.push("updated the description");

        return changes.length
          ? `Updated the task: ${changes.join(" and ")}.`
          : "Updated the task.";
      }

      case "STATUS_CHANGED":
        return `Changed the status: ${getChange("status") || "updated the status"}.`;

      case "PRIORITY_CHANGED":
        return `Changed the priority: ${getChange("priority") || "updated the priority"}.`;

      case "ASSIGNEE_CHANGED":
        return "Changed the task assignee.";

      case "DUE_DATE_CHANGED":
        return `Changed the due date: ${getChange("dueDate") || "updated the due date"}.`;

      case "COMMENT_ADDED": {
        const content =
          typeof details.content === "string" ? details.content : "";

        return content
          ? `Added a comment: "${content.slice(0, 120)}${content.length > 120 ? "..." : ""}"`
          : "Added a comment.";
      }

      case "ATTACHMENT_UPLOADED":
        return `Uploaded ${typeof details.fileName === "string" ? details.fileName : "an attachment"}.`;

      case "ATTACHMENT_DELETED":
        return `Deleted ${typeof details.fileName === "string" ? details.fileName : "an attachment"}.`;

      case "LABEL_ADDED":
        return `Added the label "${typeof details.labelName === "string" ? details.labelName : "a label"}".`;

      case "LABEL_REMOVED":
        return `Removed the label "${typeof details.labelName === "string" ? details.labelName : "a label"}".`;

      default:
        return activity.action.replaceAll("_", " ").toLowerCase() + ".";
    }
  }

  function getActivityIcon(action: string) {
    if (action.includes("COMMENT"))
      return <MessageCircle className="h-4 w-4" />;
    if (action.includes("ATTACHMENT")) return <Paperclip className="h-4 w-4" />;
    if (action.includes("LABEL")) return <Tag className="h-4 w-4" />;
    if (action.includes("DUE_DATE"))
      return <CalendarDays className="h-4 w-4" />;
    if (action.includes("ASSIGNEE")) return <UserRound className="h-4 w-4" />;
    if (action.includes("STATUS") || action.includes("PRIORITY")) {
      return <CheckCircle2 className="h-4 w-4" />;
    }

    return <Activity className="h-4 w-4" />;
  }

  useEffect(() => {
    let active = true;

    async function loadActivities() {
      setActivityLoading(true);
      setActivityError("");

      try {
        const response = await fetch(`/api/tasks/${taskId}/activities`, {
          credentials: "include",
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Failed to load activity.");
        }

        if (active) {
          setActivities(data.activities || []);
        }
      } catch (err) {
        if (active) {
          setActivityError(
            err instanceof Error ? err.message : "Could not load activity.",
          );
        }
      } finally {
        if (active) setActivityLoading(false);
      }
    }

    loadActivities();

    return () => {
      active = false;
    };
  }, [taskId]);

  useEffect(() => {
    if (
      lastEvent?.type === "TASK_ACTIVITY_CREATED" &&
      lastEvent.taskId === taskId
    ) {
      refreshActivities();
    }
  }, [lastEvent, taskId]);

  useEffect(() => {
    if (
      !lastEvent ||
      lastEvent.taskId !== taskId ||
      (lastEvent.type !== "ATTACHMENT_CREATED" &&
        lastEvent.type !== "ATTACHMENT_DELETED")
    ) {
      return;
    }

    refreshAttachments();
  }, [lastEvent, taskId]);

  async function handleUploadAttachment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedFile) {
      setAttachmentError("Please select a file.");
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setAttachmentError("");
    setAttachmentSuccess("");

    const formData = new FormData();
    formData.append("file", selectedFile);

    try {
      const attachment = await new Promise<Attachment>((resolve, reject) => {
        const xhr = new XMLHttpRequest();

        xhr.open("POST", `/api/tasks/${taskId}/attachments`);
        xhr.withCredentials = true;

        xhr.upload.onprogress = (progressEvent) => {
          if (progressEvent.lengthComputable) {
            const percentage = Math.round(
              (progressEvent.loaded / progressEvent.total) * 100,
            );

            setUploadProgress(percentage);
          }
        };

        xhr.onload = () => {
          let data: {
            attachment?: Attachment;
            message?: string;
          };

          try {
            data = JSON.parse(xhr.responseText);
          } catch {
            reject(new Error("The server returned an invalid response."));
            return;
          }

          if (xhr.status < 200 || xhr.status >= 300) {
            reject(new Error(data.message || "Failed to upload attachment."));
            return;
          }

          if (!data.attachment) {
            reject(new Error("The uploaded attachment was not returned."));
            return;
          }

          resolve(data.attachment);
        };

        xhr.onerror = () => {
          reject(new Error("Network error. Could not upload the file."));
        };

        xhr.onabort = () => {
          reject(new Error("File upload was cancelled."));
        };

        xhr.send(formData);
      });

      setAttachments((previous) => {
        if (previous.some((item) => item.id === attachment.id)) {
          return previous;
        }

        return [attachment, ...previous];
      });

      setSelectedFile(null);
      setAttachmentSuccess("File uploaded successfully.");

      const fileInput = document.getElementById(
        "task-attachment",
      ) as HTMLInputElement | null;

      if (fileInput) fileInput.value = "";
    } catch (err) {
      setAttachmentError(
        err instanceof Error ? err.message : "Could not upload file.",
      );
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  }

  async function handleDeleteAttachment(attachmentId: string) {
    setDeletingAttachmentId(attachmentId);
    setAttachmentError("");
    setAttachmentSuccess("");

    try {
      const response = await fetch(
        `/api/tasks/${taskId}/attachments?attachmentId=${encodeURIComponent(attachmentId)}`,
        {
          method: "DELETE",
          credentials: "include",
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to delete attachment.");
      }

      setAttachments((previous) =>
        previous.filter((attachment) => attachment.id !== attachmentId),
      );

      setAttachmentToDelete(null);
      setAttachmentSuccess("Attachment deleted successfully.");
      return true;
    } catch (err) {
      setAttachmentError(
        err instanceof Error ? err.message : "Could not delete attachment.",
      );
      return false;
    } finally {
      setDeletingAttachmentId("");
    }
  }

  async function handleSaveTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!editTitle.trim() || editTitle.trim().length < 2) {
      setEditError("Task title must contain at least 2 characters.");
      return;
    }

    if (!task) return;

    setSaving(true);
    setEditError("");

    const previousTask = task;

    const updatedTask: Task = {
      ...task,
      title: editTitle.trim(),
      description: editDescription.trim() || null,
      status: editStatus,
      priority: editPriority,
      assignee: members.find((member) => member.id === editAssigneeId) || null,
      dueDate: editDueDate ? new Date(editDueDate).toISOString() : null,
    };

    // Immediately update the modal and project board.
    setTask(updatedTask);
    onUpdated?.(updatedTask);

    try {
      const response = await fetch(`/api/tasks/${taskId}`, {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: updatedTask.title,
          description: updatedTask.description,
          status: updatedTask.status,
          priority: updatedTask.priority,
          assigneeId: editAssigneeId || null,
          dueDate: updatedTask.dueDate,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to update task.");
      }

      // Use the server response while preserving existing related data.
      const savedTask: Task = {
        ...updatedTask,
        ...(data.task || {}),
        project: data.task?.project || updatedTask.project,
        creator: data.task?.creator || updatedTask.creator,
        assignee:
          data.task && "assignee" in data.task
            ? data.task.assignee
            : updatedTask.assignee,
      };

      setTask(savedTask);
      onUpdated?.(savedTask);
      populateEditForm(savedTask);
      setEditing(false);
    } catch (err) {
      // Restore both the modal and board if saving fails.
      setTask(previousTask);
      onUpdated?.(previousTask);
      populateEditForm(previousTask);

      setEditError(
        err instanceof Error ? err.message : "Could not update task.",
      );
    } finally {
      setSaving(false);
    }
  }
  async function handleDeleteTask() {
    setDeleting(true);
    setDeleteError("");

    try {
      const response = await fetch(`/api/tasks/${taskId}`, {
        method: "DELETE",
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to delete task.");
      }

      onDeleted?.(taskId);
      onClose();
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : "Could not delete task.",
      );
    } finally {
      setDeleting(false);
    }
  }

  async function handleAddComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const content = commentText.trim();

    if (!content) {
      setCommentError("Comment cannot be empty.");
      return;
    }

    if (content.length > 2000) {
      setCommentError("Comment cannot exceed 2000 characters.");
      return;
    }

    setSubmitting(true);
    setCommentError("");

    try {
      const response = await fetch(`/api/tasks/${taskId}/comments`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ content }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to add comment.");
      }

      setComments((previous) => [...previous, data.comment]);
      setCommentText("");
    } catch (err) {
      setCommentError(
        err instanceof Error ? err.message : "Could not add comment.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateLabel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const name = newLabelName.trim();

    if (!name) {
      setLabelError("Please enter a label name.");
      return;
    }

    setLabelLoading(true);
    setLabelError("");
    setLabelSuccess("");

    try {
      const response = await fetch(`/api/projects/${task?.project.id}/labels`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          color: newLabelColor,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not create label.");
      }

      setLabels((previous) => [...previous, data.label]);
      setNewLabelName("");
      setNewLabelColor("#6366F1");
      setShowCreateLabel(false);
      setLabelSuccess("Label created successfully.");
    } catch (err) {
      setLabelError(
        err instanceof Error ? err.message : "Could not create label.",
      );
    } finally {
      setLabelLoading(false);
    }
  }

  async function handleAssignLabel() {
    if (!selectedLabelId) return;

    setLabelLoading(true);
    setLabelError("");
    setLabelSuccess("");

    try {
      const response = await fetch(`/api/tasks/${taskId}/labels`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ labelId: selectedLabelId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not assign label.");
      }

      setTaskLabels((previous) => {
        if (previous.some((label) => label.id === data.assignment.label.id)) {
          return previous;
        }

        return [...previous, data.assignment.label];
      });

      setSelectedLabelId("");
      setLabelSuccess("Label assigned successfully.");
    } catch (err) {
      setLabelError(
        err instanceof Error ? err.message : "Could not assign label.",
      );
    } finally {
      setLabelLoading(false);
    }
  }

  async function handleRemoveLabel(labelId: string) {
    setLabelLoading(true);
    setLabelError("");
    setLabelSuccess("");

    try {
      const response = await fetch(`/api/tasks/${taskId}/labels`, {
        method: "DELETE",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ labelId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not remove label.");
      }

      setTaskLabels((previous) =>
        previous.filter((label) => label.id !== labelId),
      );

      setLabelSuccess("Label removed successfully.");
    } catch (err) {
      setLabelError(
        err instanceof Error ? err.message : "Could not remove label.",
      );
    } finally {
      setLabelLoading(false);
    }
  }

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (attachmentToDelete) {
          setAttachmentToDelete(null);
        } else {
          onClose();
        }
      }
    }

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [onClose, attachmentToDelete]);

  const availableLabels = labels.filter(
    (label) => !taskLabels.some((assigned) => assigned.id === label.id),
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-sm sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* HEADER */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Task details
            </p>
            <h2 className="mt-1 text-lg font-bold text-slate-900">
              {task?.project?.name || "Project"}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {task && !loading && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setShowDeleteConfirmation((previous) => !previous);
                    setDeleteError("");
                  }}
                  disabled={deleting}
                  className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                >
                  Delete task
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!editing) populateEditForm(task);
                    setEditError("");
                    setEditing((previous) => !previous);
                  }}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                >
                  {editing ? "Cancel editing" : "Edit task"}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* CONTENT */}
        <div className="overflow-y-auto p-6">
          {showDeleteConfirmation && (
            <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-5">
              <div className="flex items-start gap-3">
                <div className="rounded-lg bg-red-100 p-2 text-red-600">
                  <Trash2 className="h-5 w-5" />
                </div>

                <div>
                  <h3 className="font-bold text-red-800">Delete this task?</h3>
                  <p className="mt-2 text-sm text-red-700">
                    Are you sure you want to delete "{task?.title}"? This action
                    cannot be undone.
                  </p>
                </div>
              </div>

              {deleteError && (
                <p className="mt-3 text-sm font-medium text-red-700">
                  {deleteError}
                </p>
              )}

              <div className="mt-4 flex justify-end gap-3">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => {
                    setShowDeleteConfirmation(false);
                    setDeleteError("");
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDeleteTask}
                  className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {deleting ? "Deleting..." : "Yes, delete task"}
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
              <p className="text-sm text-slate-500">Loading task details...</p>
            </div>
          ) : error ? (
            <div className="flex items-center gap-3 rounded-xl border border-red-100 bg-red-50 p-5 text-sm text-red-600">
              <AlertCircle className="h-5 w-5 shrink-0" />
              {error}
            </div>
          ) : task ? (
            <>
              {/* TASK DETAILS / ACTIVITY TABS */}
              <div className="mb-6 flex gap-2 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab("details")}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
                    activeTab === "details"
                      ? "bg-white text-indigo-700 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <FileText className="h-4 w-4" />
                  Details
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("activity")}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
                    activeTab === "activity"
                      ? "bg-white text-indigo-700 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Activity className="h-4 w-4" />
                  Activity
                  {activities.length > 0 && (
                    <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs text-indigo-700">
                      {activities.length}
                    </span>
                  )}
                </button>
              </div>

              {/* ACTIVITY TIMELINE */}
              {activeTab === "activity" && (
                <section className="rounded-xl border border-slate-100 p-5">
                  <div className="mb-6 flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        Task activity
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        A history of everything that happened to this task.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={refreshActivities}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                    >
                      Refresh
                    </button>
                  </div>

                  {activityError && (
                    <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600">
                      {activityError}
                    </div>
                  )}

                  {activityLoading ? (
                    <div className="flex min-h-40 items-center justify-center gap-3 text-sm text-slate-500">
                      <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
                      Loading activity...
                    </div>
                  ) : activities.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center">
                      <Activity className="mx-auto h-9 w-9 text-slate-300" />
                      <p className="mt-3 text-sm font-semibold text-slate-700">
                        No activity yet
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        Changes, comments, and uploads will appear here.
                      </p>
                    </div>
                  ) : (
                    <div className="relative">
                      <div className="absolute bottom-5 left-[17px] top-5 w-px bg-slate-200" />

                      <div className="space-y-6">
                        {activities.map((activity) => (
                          <div
                            key={activity.id}
                            className="relative flex gap-4"
                          >
                            <div className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-indigo-100 bg-indigo-50 text-indigo-600">
                              {getActivityIcon(activity.action)}
                            </div>

                            <div className="min-w-0 flex-1 pt-1">
                              <p className="text-sm leading-6 text-slate-700">
                                <span className="font-semibold text-slate-900">
                                  {activity.user?.name || "A team member"}
                                </span>{" "}
                                {getActivityDescription(activity)}
                              </p>

                              <p className="mt-1 text-xs text-slate-400">
                                {new Date(activity.createdAt).toLocaleString()}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* EXISTING TASK DETAILS */}
              {activeTab === "details" && (
                <div className="space-y-8">
                  {!editing && (
                    <section>
                      <h3 className="text-2xl font-bold tracking-tight text-slate-900">
                        {task.title}
                      </h3>

                      <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                        {task.description || "No description provided."}
                      </p>

                      <div className="mt-5 flex flex-wrap gap-2">
                        <span className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700">
                          {statusLabels[task.status] || task.status}
                        </span>

                        <span
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${priorityStyles[task.priority]}`}
                        >
                          {task.priority} priority
                        </span>
                      </div>
                    </section>
                  )}

                  {/* TASK LABELS */}
                  <section className="rounded-xl border border-slate-100 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
                          <Tag className="h-5 w-5" />
                        </div>

                        <div>
                          <h3 className="text-base font-bold text-slate-900">
                            Task labels
                          </h3>
                          <p className="mt-1 text-xs text-slate-500">
                            Organize this task with project labels.
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setShowCreateLabel((previous) => !previous);
                          setLabelError("");
                          setLabelSuccess("");
                        }}
                        className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-50"
                      >
                        {showCreateLabel ? (
                          <X className="h-4 w-4" />
                        ) : (
                          <Plus className="h-4 w-4" />
                        )}
                        {showCreateLabel ? "Cancel" : "Create label"}
                      </button>
                    </div>

                    {taskLabels.length > 0 ? (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {taskLabels.map((label) => (
                          <span
                            key={label.id}
                            className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold"
                            style={{
                              backgroundColor: `${label.color}18`,
                              color: label.color,
                            }}
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: label.color }}
                            />
                            {label.name}

                            <button
                              type="button"
                              disabled={labelLoading}
                              onClick={() => handleRemoveLabel(label.id)}
                              aria-label={`Remove ${label.name} label`}
                              className="ml-1 font-bold opacity-70 hover:opacity-100 disabled:opacity-40"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-4 text-sm text-slate-400">
                        No labels assigned to this task.
                      </p>
                    )}

                    <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                      <select
                        value={selectedLabelId}
                        onChange={(event) =>
                          setSelectedLabelId(event.target.value)
                        }
                        disabled={labelLoading || availableLabels.length === 0}
                        className={`${inputClass} flex-1`}
                      >
                        <option value="">Select a project label...</option>
                        {availableLabels.map((label) => (
                          <option key={label.id} value={label.id}>
                            {label.name}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={handleAssignLabel}
                        disabled={!selectedLabelId || labelLoading}
                        className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Assign label
                      </button>
                    </div>

                    {showCreateLabel && (
                      <form
                        onSubmit={handleCreateLabel}
                        className="mt-5 space-y-4 rounded-xl bg-slate-50 p-4"
                      >
                        <h4 className="text-sm font-bold text-slate-800">
                          Create a project label
                        </h4>

                        <input
                          value={newLabelName}
                          onChange={(event) =>
                            setNewLabelName(event.target.value)
                          }
                          placeholder="e.g. Bug, Feature, Design..."
                          maxLength={30}
                          required
                          className={inputClass}
                        />

                        <div>
                          <p className="mb-3 text-xs font-semibold text-slate-600">
                            Choose a color
                          </p>

                          <div className="flex flex-wrap gap-3">
                            {labelColors.map((color) => (
                              <button
                                key={color}
                                type="button"
                                onClick={() => setNewLabelColor(color)}
                                aria-label={`Select color ${color}`}
                                className={`h-8 w-8 rounded-full transition ${
                                  newLabelColor === color
                                    ? "ring-2 ring-offset-2 ring-slate-500"
                                    : "hover:scale-110"
                                }`}
                                style={{ backgroundColor: color }}
                              />
                            ))}
                          </div>
                        </div>

                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={labelLoading || !newLabelName.trim()}
                            className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                          >
                            {labelLoading ? "Creating..." : "Create label"}
                          </button>
                        </div>
                      </form>
                    )}

                    {labelError && (
                      <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
                        {labelError}
                      </p>
                    )}

                    {labelSuccess && (
                      <p className="mt-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
                        {labelSuccess}
                      </p>
                    )}
                  </section>

                  {/* EDIT TASK */}
                  {editing ? (
                    <section>
                      <h3 className="mb-5 text-lg font-bold text-slate-900">
                        Edit task
                      </h3>

                      {editError && (
                        <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600">
                          {editError}
                        </div>
                      )}

                      <form onSubmit={handleSaveTask} className="space-y-5">
                        <div>
                          <label className="mb-2 block text-sm font-semibold text-slate-700">
                            Task title
                          </label>
                          <input
                            value={editTitle}
                            onChange={(event) =>
                              setEditTitle(event.target.value)
                            }
                            minLength={2}
                            maxLength={150}
                            required
                            className={inputClass}
                          />
                        </div>

                        <div>
                          <label className="mb-2 block text-sm font-semibold text-slate-700">
                            Description
                          </label>
                          <textarea
                            value={editDescription}
                            onChange={(event) =>
                              setEditDescription(event.target.value)
                            }
                            maxLength={2000}
                            rows={4}
                            className={inputClass}
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <label className="mb-2 block text-sm font-semibold text-slate-700">
                              Status
                            </label>
                            <select
                              value={editStatus}
                              onChange={(event) =>
                                setEditStatus(
                                  event.target.value as Task["status"],
                                )
                              }
                              className={inputClass}
                            >
                              <option value="TODO">To Do</option>
                              <option value="IN_PROGRESS">In Progress</option>
                              <option value="DONE">Done</option>
                            </select>
                          </div>

                          <div>
                            <label className="mb-2 block text-sm font-semibold text-slate-700">
                              Priority
                            </label>
                            <select
                              value={editPriority}
                              onChange={(event) =>
                                setEditPriority(
                                  event.target.value as Task["priority"],
                                )
                              }
                              className={inputClass}
                            >
                              <option value="LOW">Low</option>
                              <option value="MEDIUM">Medium</option>
                              <option value="HIGH">High</option>
                              <option value="URGENT">Urgent</option>
                            </select>
                          </div>

                          <div>
                            <label className="mb-2 block text-sm font-semibold text-slate-700">
                              Assignee
                            </label>
                            <select
                              value={editAssigneeId}
                              onChange={(event) =>
                                setEditAssigneeId(event.target.value)
                              }
                              className={inputClass}
                            >
                              <option value="">Unassigned</option>
                              {members.map((member) => (
                                <option key={member.id} value={member.id}>
                                  {member.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="mb-2 block text-sm font-semibold text-slate-700">
                              Due date
                            </label>
                            <input
                              type="datetime-local"
                              value={editDueDate}
                              onChange={(event) =>
                                setEditDueDate(event.target.value)
                              }
                              className={inputClass}
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-5">
                          <button
                            type="button"
                            onClick={() => {
                              populateEditForm(task);
                              setEditing(false);
                              setEditError("");
                            }}
                            className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                          >
                            Cancel
                          </button>

                          <button
                            type="submit"
                            disabled={saving}
                            className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
                          >
                            {saving ? "Saving..." : "Save changes"}
                          </button>
                        </div>
                      </form>
                    </section>
                  ) : (
                    /* TASK INFORMATION */
                    <section className="grid grid-cols-1 gap-4 rounded-xl border border-slate-100 bg-slate-50/70 p-5 sm:grid-cols-2">
                      <div>
                        <div className="flex items-center gap-2 text-slate-400">
                          <UserRound className="h-4 w-4" />
                          <p className="text-xs font-medium">Created by</p>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-slate-800">
                          {task.creator?.name || "Unknown"}
                        </p>
                      </div>

                      <div>
                        <div className="flex items-center gap-2 text-slate-400">
                          <UserRound className="h-4 w-4" />
                          <p className="text-xs font-medium">Assigned to</p>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-slate-800">
                          {task.assignee?.name || "Unassigned"}
                        </p>
                      </div>

                      <div>
                        <div className="flex items-center gap-2 text-slate-400">
                          <CalendarDays className="h-4 w-4" />
                          <p className="text-xs font-medium">Due date</p>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-slate-800">
                          {task.dueDate
                            ? new Date(task.dueDate).toLocaleString()
                            : "No due date"}
                        </p>
                      </div>

                      <div>
                        <div className="flex items-center gap-2 text-slate-400">
                          <Clock3 className="h-4 w-4" />
                          <p className="text-xs font-medium">Created on</p>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-slate-800">
                          {new Date(task.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                    </section>
                  )}

                  {/* TASK ATTACHMENTS */}
                  <section className="rounded-xl border border-slate-100 p-5">
                    <div className="flex items-center gap-3">
                      <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
                        <Paperclip className="h-5 w-5" />
                      </div>

                      <div>
                        <h3 className="text-base font-bold text-slate-900">
                          Attachments
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">
                          Share documents and files with your project team.
                        </p>
                      </div>

                      <span className="ml-auto rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                        {attachments.length}
                      </span>
                    </div>

                    <form onSubmit={handleUploadAttachment} className="mt-5">
                      <label
                        htmlFor="task-attachment"
                        className="mb-2 block text-sm font-semibold text-slate-700"
                      >
                        Choose a file
                      </label>

                      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 transition hover:border-indigo-300 hover:bg-indigo-50/30">
                        <input
                          id="task-attachment"
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.doc,.docx,.xls,.xlsx"
                          disabled={uploading}
                          onChange={(event) => {
                            setSelectedFile(event.target.files?.[0] || null);
                            setAttachmentError("");
                            setAttachmentSuccess("");
                          }}
                          className="w-full text-sm text-slate-600 file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100"
                        />

                        {selectedFile && (
                          <div className="mt-3 flex items-center gap-2 text-xs text-slate-600">
                            <FileText className="h-4 w-4 text-indigo-600" />
                            <span className="max-w-[220px] truncate font-medium">
                              {selectedFile.name}
                            </span>
                            <span className="text-slate-400">
                              ({formatFileSize(selectedFile.size)})
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                        <p className="text-xs text-slate-400">
                          PDF, images, Word and Excel · Maximum 10 MB
                        </p>

                        <button
                          type="submit"
                          disabled={!selectedFile || uploading}
                          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {uploading ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              Uploading...
                            </>
                          ) : (
                            <>
                              <UploadCloud className="h-4 w-4" />
                              Upload file
                            </>
                          )}
                        </button>
                      </div>

                      {uploading && (
                        <div className="mt-4">
                          <div className="mb-2 flex items-center justify-between text-xs font-medium text-slate-600">
                            <span>Uploading your file</span>
                            <span>{uploadProgress}%</span>
                          </div>

                          <div
                            className="h-2 overflow-hidden rounded-full bg-slate-100"
                            role="progressbar"
                            aria-valuenow={uploadProgress}
                            aria-valuemin={0}
                            aria-valuemax={100}
                          >
                            <div
                              className="h-full rounded-full bg-indigo-600 transition-all duration-200"
                              style={{ width: `${uploadProgress}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </form>

                    {attachmentError && (
                      <div className="mt-3 flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{attachmentError}</span>
                      </div>
                    )}

                    {attachmentSuccess && (
                      <div className="mt-3 flex items-center gap-2 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>{attachmentSuccess}</span>
                      </div>
                    )}

                    <div className="mt-5 space-y-3">
                      {attachments.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center">
                          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                            <Paperclip className="h-6 w-6" />
                          </div>

                          <p className="mt-3 text-sm font-semibold text-slate-700">
                            No attachments yet
                          </p>
                          <p className="mt-1 text-xs text-slate-400">
                            Upload your first file to share it with the team.
                          </p>
                        </div>
                      ) : (
                        attachments.map((attachment) => (
                          <div
                            key={attachment.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-4 transition hover:border-indigo-100 hover:bg-slate-50/70"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                                {getFileIcon(attachment.mimeType)}
                              </div>

                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-slate-800">
                                  {attachment.fileName}
                                </p>

                                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                                  <span>
                                    {formatFileSize(attachment.sizeBytes)}
                                  </span>
                                  <span>·</span>
                                  <span>
                                    {attachment.uploadedBy?.name || "Unknown"}
                                  </span>
                                  <span>·</span>
                                  <span>
                                    {new Date(
                                      attachment.createdAt,
                                    ).toLocaleDateString()}
                                  </span>
                                </p>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              {attachment.downloadUrl ? (
                                <a
                                  href={attachment.downloadUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  Download
                                </a>
                              ) : (
                                <span className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-400">
                                  Unavailable
                                </span>
                              )}

                              {attachment.canDelete !== false && (
                                <button
                                  type="button"
                                  disabled={
                                    deletingAttachmentId === attachment.id
                                  }
                                  onClick={() => {
                                    setAttachmentError("");
                                    setAttachmentToDelete(attachment);
                                  }}
                                  aria-label={`Delete ${attachment.fileName}`}
                                  title="Delete attachment"
                                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-100 text-red-500 transition hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {deletingAttachmentId === attachment.id ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <Trash2 className="h-4 w-4" />
                                  )}
                                </button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </section>

                  {/* COMMENTS */}
                  <section>
                    <div className="mb-5 flex items-center gap-3">
                      <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
                        <MessageCircle className="h-5 w-5" />
                      </div>

                      <div>
                        <h3 className="text-base font-bold text-slate-900">
                          Discussion
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">
                          {comments.length}{" "}
                          {comments.length === 1 ? "comment" : "comments"}
                        </p>
                      </div>
                    </div>

                    {commentError && (
                      <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600">
                        {commentError}
                      </div>
                    )}

                    {comments.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center">
                        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                          <MessageCircle className="h-5 w-5" />
                        </div>

                        <p className="mt-3 text-sm font-semibold text-slate-700">
                          No comments yet
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          Start the conversation with your team.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-5">
                        {comments.map((comment) => (
                          <div key={comment.id} className="flex gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">
                              {comment.user?.name?.charAt(0).toUpperCase() ||
                                "U"}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-semibold text-slate-800">
                                  {comment.user?.name || "Unknown user"}
                                </p>
                                <p className="text-xs text-slate-400">
                                  {new Date(comment.createdAt).toLocaleString()}
                                </p>
                              </div>

                              <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-slate-600">
                                {comment.content}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <form onSubmit={handleAddComment} className="mt-6">
                      <label
                        htmlFor="task-comment"
                        className="mb-2 block text-sm font-semibold text-slate-700"
                      >
                        Add a comment
                      </label>

                      <textarea
                        id="task-comment"
                        value={commentText}
                        onChange={(event) => setCommentText(event.target.value)}
                        placeholder="Share an update with your team..."
                        rows={3}
                        maxLength={2000}
                        className={`${inputClass} resize-none`}
                      />

                      <div className="mt-3 flex items-center justify-between">
                        <p className="text-xs text-slate-400">
                          {commentText.length}/2000 characters
                        </p>

                        <button
                          type="submit"
                          disabled={submitting || !commentText.trim()}
                          className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {submitting ? "Posting..." : "Post comment"}
                        </button>
                      </div>
                    </form>
                  </section>
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>

      {/* ATTACHMENT DELETE CONFIRMATION */}
      {attachmentToDelete && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !deletingAttachmentId) {
              setAttachmentToDelete(null);
            }
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
                <Trash2 className="h-5 w-5" />
              </div>

              <div className="min-w-0">
                <h3 className="text-lg font-bold text-slate-900">
                  Delete attachment?
                </h3>

                <p className="mt-2 text-sm leading-6 text-slate-500">
                  Are you sure you want to delete{" "}
                  <span className="font-semibold text-slate-700">
                    {attachmentToDelete.fileName}
                  </span>
                  ? This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={!!deletingAttachmentId}
                onClick={() => setAttachmentToDelete(null)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={!!deletingAttachmentId}
                onClick={() => handleDeleteAttachment(attachmentToDelete.id)}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {deletingAttachmentId === attachmentToDelete.id ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4" />
                    Delete attachment
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
