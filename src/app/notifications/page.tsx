"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type Notification = {
  id: string;
  type: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  actor: {
    id: string;
    name: string;
    email: string;
  } | null;
  task: {
    id: string;
    title: string;
  } | null;
};

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export default function NotificationsPage() {
  const router = useRouter();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  const loadNotifications = useCallback(async (page = 1) => {
    try {
      if (page === 1) {
        setLoading(true);
      } else {
        setLoadingMore(true);
      }

      setError("");

      const response = await fetch(
        `/api/notifications?page=${page}&limit=20`,
        { credentials: "include" }
      );

      if (response.status === 401) {
        router.push("/login");
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to load notifications");
      }

      setNotifications((previous) =>
        page === 1
          ? data.notifications
          : [...previous, ...data.notifications]
      );

      setUnreadCount(data.unreadCount);
      setPagination(data.pagination);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong"
      );
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [router]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const markAsRead = async (notificationId: string) => {
    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ notificationId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not update notification");
      }

      setNotifications((previous) =>
        previous.map((notification) =>
          notification.id === notificationId
            ? { ...notification, isRead: true }
            : notification
        )
      );

      setUnreadCount((previous) => Math.max(0, previous - 1));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong"
      );
    }
  };

  const handleOpenNotification = async (
  notification: Notification
) => {
  if (!notification.isRead) {
    await markAsRead(notification.id);
  }

  // Notifications without a task, such as PROJECT_ADDED.
  if (!notification.task) {
    router.push("/dashboard");
    return;
  }

  try {
    const response = await fetch(
      `/api/tasks/${notification.task.id}`,
      { credentials: "include" }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Could not open task");
    }

    router.push(
      `/projects/${data.task.project.id}?taskId=${notification.task.id}`
    );
  } catch (err) {
    setError(
      err instanceof Error ? err.message : "Could not open task"
    );
  }
};

  const markAllAsRead = async () => {
    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ markAllAsRead: true }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not update notifications");
      }

      setNotifications((previous) =>
        previous.map((notification) => ({
          ...notification,
          isRead: true,
        }))
      );

      setUnreadCount(0);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong"
      );
    }
  };

  const deleteNotification = async (notificationId: string) => {
    try {
      const response = await fetch(
        `/api/notifications/${notificationId}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not delete notification");
      }

      const deleted = notifications.find(
        (notification) => notification.id === notificationId
      );

      setNotifications((previous) =>
        previous.filter((notification) => notification.id !== notificationId)
      );

      if (deleted && !deleted.isRead) {
        setUnreadCount((previous) => Math.max(0, previous - 1));
      }

      setPagination((previous) =>
        previous
          ? { ...previous, total: Math.max(0, previous.total - 1) }
          : previous
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong"
      );
    }
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  const loadMore = () => {
    if (pagination && pagination.page < pagination.totalPages) {
      loadNotifications(pagination.page + 1);
    }
  };

  return (
    <main className="min-h-screen bg-[#F5F6FA]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
          <Link href="/dashboard" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-xl font-bold text-white">
              W
            </div>
            <span className="text-xl font-bold tracking-tight text-[#202C45]">
              Workify
            </span>
          </Link>

          <Link
            href="/dashboard"
            className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
          >
            ← Back to dashboard
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-6 py-10">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-[#202C45]">
              Notifications
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Stay up to date with your projects and team activity.
            </p>
            <p className="mt-2 text-sm font-medium text-indigo-600">
              {unreadCount} unread notifications
            </p>
          </div>

          <button
            onClick={markAllAsRead}
            disabled={unreadCount === 0}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Mark all as read
          </button>
        </div>

        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-20">
            <div className="h-9 w-9 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />
          </div>
        ) : notifications.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white px-6 py-20 text-center shadow-sm">
            <div className="mb-4 text-4xl">🔔</div>
            <h2 className="text-lg font-bold text-[#202C45]">
              You're all caught up!
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              You don't have any notifications yet.
            </p>
            <Link
              href="/dashboard"
              className="mt-6 inline-block rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700"
            >
              Go to dashboard
            </Link>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {notifications.map((notification) => (
              <div
                key={notification.id}
                className={`flex items-start gap-4 border-b border-slate-100 p-5 transition last:border-b-0 hover:bg-slate-50/70 ${
                  !notification.isRead ? "bg-indigo-50/40" : ""
                }`}
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-lg">
                  {notification.type === "TASK_ASSIGNED"
  ? "📋"
  : notification.type === "NEW_COMMENT"
    ? "💬"
    : notification.type === "PROJECT_ADDED"
      ? "👥"
      : "🔔"}
                </div>

                <div className="min-w-0 flex-1">
  <button
    type="button"
    onClick={() => handleOpenNotification(notification)}
    className="w-full text-left"
  >
    <div className="flex flex-wrap items-center gap-2">
      <p className="text-sm font-semibold text-[#202C45]">
        {notification.actor?.name || "Workify"}
      </p>

      {!notification.isRead && (
        <span className="h-2 w-2 rounded-full bg-indigo-600" />
      )}
    </div>

    <p className="mt-1 text-sm leading-6 text-slate-600">
      {notification.message}
    </p>

    {notification.task && (
      <p className="mt-1 text-xs font-medium text-indigo-600">
        Task: {notification.task.title}
      </p>
    )}

    <p className="mt-2 text-xs text-slate-400">
      {formatDate(notification.createdAt)}
    </p>

    <p className="mt-2 text-xs font-semibold text-indigo-600">
      {notification.task ? "Open task →" : "Open dashboard →"}
    </p>
  </button>

  <div className="mt-3 flex flex-wrap gap-4">
    {!notification.isRead && (
      <button
        onClick={() => markAsRead(notification.id)}
        className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
      >
        Mark as read
      </button>
    )}

    <button
      onClick={() => deleteNotification(notification.id)}
      className="text-xs font-semibold text-red-500 hover:text-red-700"
    >
      Delete
    </button>
  </div>
</div>
              </div>
            ))}

            {pagination && pagination.page < pagination.totalPages && (
              <div className="border-t border-slate-100 p-5 text-center">
                <button
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  {loadingMore ? "Loading..." : "Load more"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}