"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { useWebSocket } from "@/components/providers/WebSocketProvider";

export default function NotificationBell() {
  const [unreadCount, setUnreadCount] = useState(0);
  const { lastEvent } = useWebSocket();

  const loadUnreadCount = useCallback(async () => {
    try {
      const response = await fetch("/api/notifications?limit=1", {
        credentials: "include",
        cache: "no-store",
      });

      if (!response.ok) return;

      const data = await response.json();

      setUnreadCount(
        typeof data.unreadCount === "number"
          ? Math.max(0, data.unreadCount)
          : 0,
      );
    } catch (error) {
      console.error("Failed to load unread notifications:", error);
    }
  }, []);

  // Load the initial unread count.
  useEffect(() => {
    loadUnreadCount();
  }, [loadUnreadCount]);

  // Refresh when notification events arrive.
  useEffect(() => {
    if (lastEvent?.type === "NEW_NOTIFICATION") {
      loadUnreadCount();
    }
  }, [lastEvent, loadUnreadCount]);

  // Refresh when the user returns to the browser tab.
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        loadUnreadCount();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [loadUnreadCount]);

  // Refresh when notifications are read or deleted.
  useEffect(() => {
    const handleNotificationsChange = () => {
      loadUnreadCount();
    };

    window.addEventListener("notifications-updated", handleNotificationsChange);

    return () => {
      window.removeEventListener(
        "notifications-updated",
        handleNotificationsChange,
      );
    };
  }, [loadUnreadCount]);

  return (
    <Link
      href="/notifications"
      aria-label={`Notifications, ${unreadCount} unread`}
      className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
    >
      <Bell size={19} />

      {unreadCount > 0 && (
        <span
          aria-live="polite"
          className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white"
        >
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </Link>
  );
}
