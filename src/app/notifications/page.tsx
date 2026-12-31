"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  Bell,
  BellRing,
  Check,
  CheckCheck,
  ClipboardList,
  MessageCircle,
  Users,
  Trash2,
  RefreshCw,
  Inbox,
  Filter,
  Circle,
} from "lucide-react";
import { useWebSocket } from "@/components/providers/WebSocketProvider";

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

type FilterType = "ALL" | "UNREAD" | "READ";

function getNotificationIcon(type: string) {
  switch (type) {
    case "TASK_ASSIGNED":
      return ClipboardList;
    case "NEW_COMMENT":
      return MessageCircle;
    case "PROJECT_ADDED":
      return Users;
    default:
      return Bell;
  }
}

function getNotificationLabel(type: string) {
  switch (type) {
    case "TASK_ASSIGNED":
      return "Task assignment";
    case "NEW_COMMENT":
      return "New comment";
    case "PROJECT_ADDED":
      return "Project invitation";
    default:
      return "Notification";
  }
}

function formatDate(date: string) {
  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return "Unknown date";
  }

  return parsedDate.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function NotificationsPage() {
  const router = useRouter();
  const { lastEvent } = useWebSocket();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pagination, setPagination] = useState<Pagination | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<FilterType>("ALL");
  const [processingIds, setProcessingIds] = useState<string[]>([]);
  const [markingAll, setMarkingAll] = useState(false);

  const notifyNotificationsUpdated = () => {
    window.dispatchEvent(new Event("notifications-updated"));
  };

  const loadNotifications = useCallback(
    async (page = 1, silent = false) => {
      try {
        if (page === 1 && !silent) {
          setLoading(true);
        } else if (page > 1) {
          setLoadingMore(true);
        }

        setError("");

        const response = await fetch(
          `/api/notifications?page=${page}&limit=20`,
          {
            credentials: "include",
            cache: "no-store",
          },
        );

        if (response.status === 401) {
          router.push("/login");
          return;
        }

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Failed to load notifications.");
        }

        const receivedNotifications: Notification[] = Array.isArray(
          data.notifications,
        )
          ? data.notifications
          : [];

        setNotifications((previous) =>
          page === 1
            ? receivedNotifications
            : [
                ...previous,
                ...receivedNotifications.filter(
                  (item) => !previous.some((old) => old.id === item.id),
                ),
              ],
        );

        setUnreadCount(
          typeof data.unreadCount === "number" ? data.unreadCount : 0,
        );

        setPagination(data.pagination ?? null);
      } catch (err) {
        console.error("Notifications error:", err);

        setError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [router],
  );

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  // Refresh when a new notification arrives.
  useEffect(() => {
    if (lastEvent?.type === "NEW_NOTIFICATION") {
      loadNotifications(1, true);
    }
  }, [lastEvent, loadNotifications]);

  // Refresh when returning to the page.
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        loadNotifications(1, true);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [loadNotifications]);

  const filteredNotifications = useMemo(() => {
    switch (filter) {
      case "UNREAD":
        return notifications.filter((item) => !item.isRead);
      case "READ":
        return notifications.filter((item) => item.isRead);
      default:
        return notifications;
    }
  }, [notifications, filter]);

  const markAsRead = async (notificationId: string) => {
    const notification = notifications.find(
      (item) => item.id === notificationId,
    );

    if (!notification || notification.isRead) return true;

    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ notificationId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not update notification.");
      }

      setNotifications((previous) =>
        previous.map((item) =>
          item.id === notificationId ? { ...item, isRead: true } : item,
        ),
      );

      setUnreadCount((previous) => Math.max(0, previous - 1));

      notifyNotificationsUpdated();

      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      return false;
    }
  };

  const handleOpenNotification = async (notification: Notification) => {
    if (!notification.isRead) {
      await markAsRead(notification.id);
    }

    if (!notification.task) {
      router.push("/dashboard");
      return;
    }

    try {
      const response = await fetch(`/api/tasks/${notification.task.id}`, {
        credentials: "include",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not open task.");
      }

      router.push(
        `/projects/${data.task.project.id}?taskId=${notification.task.id}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open task.");
    }
  };

  const markAllAsRead = async () => {
    if (unreadCount === 0 || markingAll) return;

    try {
      setMarkingAll(true);

      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ markAllAsRead: true }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not update notifications.");
      }

      setNotifications((previous) =>
        previous.map((item) => ({ ...item, isRead: true })),
      );

      setUnreadCount(0);
      notifyNotificationsUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setMarkingAll(false);
    }
  };

  const deleteNotification = async (notificationId: string) => {
    const notification = notifications.find(
      (item) => item.id === notificationId,
    );

    if (!notification) return;

    try {
      setProcessingIds((previous) => [...previous, notificationId]);

      const response = await fetch(`/api/notifications/${notificationId}`, {
        method: "DELETE",
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not delete notification.");
      }

      setNotifications((previous) =>
        previous.filter((item) => item.id !== notificationId),
      );

      if (!notification.isRead) {
        setUnreadCount((previous) => Math.max(0, previous - 1));
      }

      notifyNotificationsUpdated();

      setPagination((previous) =>
        previous
          ? { ...previous, total: Math.max(0, previous.total - 1) }
          : previous,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setProcessingIds((previous) =>
        previous.filter((id) => id !== notificationId),
      );
    }
  };

  const loadMore = () => {
    if (pagination && pagination.page < pagination.totalPages && !loadingMore) {
      loadNotifications(pagination.page + 1);
    }
  };

  const filters: { id: FilterType; label: string; count: number }[] = [
    {
      id: "ALL",
      label: "All",
      count: pagination?.total ?? notifications.length,
    },
    { id: "UNREAD", label: "Unread", count: unreadCount },
    {
      id: "READ",
      label: "Read",
      count: Math.max(
        0,
        (pagination?.total ?? notifications.length) - unreadCount,
      ),
    },
  ];

  return (
    <main className="min-h-screen bg-[#F5F6FA] transition-colors duration-200 dark:bg-slate-950">
      {/* HEADER */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-3 sm:px-6">
          {/* LOGO - LEFT */}
          <Link href="/dashboard" className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center">
              <Image
                src="/favicon.svg"
                alt="Workify logo"
                width={30}
                height={30}
                priority
              />
            </div>

            <span className="text-xl font-bold tracking-tight text-[#202C45] dark:text-slate-100">
              Workify
            </span>
          </Link>

          {/* BACK BUTTON - RIGHT */}
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-xl bg-[#202C45] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#303F60] dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            <span className="hidden sm:inline">Go to Dashboard</span>
            <span className="sm:hidden">Dashboard</span>
          </Link>
        </div>
      </header>
      <div className="mx-auto max-w-4xl px-5 py-8 sm:px-6 sm:py-10">
        {/* PAGE TITLE */}
        <div className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <div className="mb-3 flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E9EDF5] text-[#385F71] dark:bg-slate-800 dark:text-indigo-400">
                <BellRing size={21} />
              </div>

              <h1 className="text-3xl font-bold tracking-tight text-[#202C45] dark:text-slate-100">
                Notifications
              </h1>
            </div>

            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Stay up to date with your projects and team activity.
            </p>

            <p className="mt-3 text-sm font-semibold text-[#385F71] dark:text-indigo-400">
              {unreadCount} unread{" "}
              {unreadCount === 1 ? "notification" : "notifications"}
            </p>
          </div>

          <button
            onClick={markAllAsRead}
            disabled={unreadCount === 0 || markingAll}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#202C45] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#303F60] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            {markingAll ? (
              <RefreshCw size={16} className="animate-spin" />
            ) : (
              <CheckCheck size={16} />
            )}
            {markingAll ? "Updating..." : "Mark all as read"}
          </button>
        </div>

        {/* ERROR */}
        {error && (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            <p>{error}</p>
            <button
              onClick={() => setError("")}
              className="shrink-0 font-semibold hover:text-red-900 dark:hover:text-red-200"
              aria-label="Dismiss error"
            >
              ×
            </button>
          </div>
        )}

        {/* FILTERS */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-700 dark:bg-slate-800">
            {filters.map((item) => (
              <button
                key={item.id}
                onClick={() => setFilter(item.id)}
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                  filter === item.id
                    ? "bg-[#202C45] text-white shadow-sm dark:bg-indigo-600"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100"
                }`}
              >
                {item.label}
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] ${
                    filter === item.id
                      ? "bg-white/15 text-white"
                      : "bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300"
                  }`}
                >
                  {item.count}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs font-medium text-slate-400 dark:text-slate-500">
            <Filter size={14} />
            {filteredNotifications.length} shown
          </div>
        </div>

        {/* CONTENT */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-28 animate-pulse rounded-2xl border border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-800"
              />
            ))}
          </div>
        ) : notifications.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white px-6 py-20 text-center shadow-sm dark:border-slate-700 dark:bg-slate-800">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EEF1F8] text-[#385F71] dark:bg-slate-700 dark:text-indigo-400">
              <Inbox size={27} />
            </div>

            <h2 className="text-lg font-bold text-[#202C45] dark:text-slate-100">
              You're all caught up!
            </h2>

            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              You don't have any notifications yet.
            </p>

            <Link
              href="/dashboard"
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#202C45] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#303F60] dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              Go to dashboard
            </Link>
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm dark:border-slate-700 dark:bg-slate-800">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#EEF1F8] text-[#385F71] dark:bg-slate-700 dark:text-indigo-400">
              <CheckCheck size={24} />
            </div>

            <h2 className="font-bold text-[#202C45] dark:text-slate-100">
              No {filter.toLowerCase()} notifications
            </h2>

            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Try switching to another filter.
            </p>

            <button
              onClick={() => setFilter("ALL")}
              className="mt-4 text-sm font-semibold text-[#385F71] hover:underline dark:text-indigo-400"
            >
              View all notifications
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredNotifications.map((notification) => {
              const Icon = getNotificationIcon(notification.type);
              const isProcessing = processingIds.includes(notification.id);

              return (
                <article
                  key={notification.id}
                  className={`group relative rounded-2xl border p-4 transition sm:p-5 ${
                    !notification.isRead
                      ? "border-[#D8E0ED] bg-white shadow-sm dark:border-indigo-500/30 dark:bg-slate-800"
                      : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-slate-600"
                  }`}
                >
                  {!notification.isRead && (
                    <span className="absolute bottom-0 left-0 top-0 w-1 rounded-l-2xl bg-[#385F71] dark:bg-indigo-500" />
                  )}

                  <div className="flex items-start gap-4">
                    {/* ICON */}
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                        !notification.isRead
                          ? "bg-[#E9EDF5] text-[#385F71] dark:bg-indigo-500/15 dark:text-indigo-400"
                          : "bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400"
                      }`}
                    >
                      <Icon size={19} />
                    </div>

                    {/* DETAILS */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#202C45] dark:text-slate-100">
                          {notification.actor?.name || "Workify"}
                        </span>

                        <span className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-700 dark:text-slate-300">
                          {getNotificationLabel(notification.type)}
                        </span>

                        {!notification.isRead && (
                          <span className="flex items-center gap-1 text-[10px] font-bold text-[#385F71] dark:text-indigo-400">
                            <Circle size={7} fill="currentColor" />
                            NEW
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOpenNotification(notification)}
                        className="mt-2 block w-full text-left"
                      >
                        <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
                          {notification.message}
                        </p>

                        {notification.task && (
                          <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#F3F5F9] px-2.5 py-1.5 text-xs font-semibold text-[#385F71] dark:bg-slate-700 dark:text-indigo-300">
                            <ClipboardList size={13} />
                            {notification.task.title}
                            <ArrowUpRight size={12} />
                          </p>
                        )}
                      </button>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-slate-400 dark:text-slate-500">
                          {formatDate(notification.createdAt)}
                        </span>

                        <div className="flex items-center gap-3">
                          {!notification.isRead && (
                            <button
                              onClick={() => markAsRead(notification.id)}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#385F71] transition hover:text-[#202C45] dark:text-indigo-400 dark:hover:text-indigo-300"
                            >
                              <Check size={14} />
                              Mark as read
                            </button>
                          )}

                          <button
                            onClick={() => deleteNotification(notification.id)}
                            disabled={isProcessing}
                            aria-label="Delete notification"
                            title="Delete notification"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 transition hover:text-red-600 disabled:opacity-40 dark:text-slate-500 dark:hover:text-red-400"
                          >
                            {isProcessing ? (
                              <RefreshCw size={14} className="animate-spin" />
                            ) : (
                              <Trash2 size={14} />
                            )}
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}

            {/* LOAD MORE */}
            {pagination && pagination.page < pagination.totalPages && (
              <div className="pt-3 text-center">
                <button
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-600 shadow-sm transition hover:border-[#C8D2E2] hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-700"
                >
                  {loadingMore ? (
                    <>
                      <RefreshCw size={15} className="animate-spin" />
                      Loading...
                    </>
                  ) : (
                    "Load more notifications"
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
