"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useWebSocket } from "@/components/providers/WebSocketProvider";
import { Bell } from "lucide-react"

export default function NotificationBell() {
  const [unreadCount, setUnreadCount] = useState(0);
  const { lastEvent } = useWebSocket();

  const loadUnreadCount = useCallback(async () => {
    try {
      const response = await fetch("/api/notifications?limit=1", {
        credentials: "include",
      });

      if (!response.ok) return;

      const data = await response.json();
      setUnreadCount(data.unreadCount ?? 0);
    } catch (error) {
      console.error("Failed to load unread notifications:", error);
    }
  }, []);

  // Load the initial unread count.
  useEffect(() => {
    loadUnreadCount();
  }, [loadUnreadCount]);

  // Refresh the count when a new notification arrives.
  useEffect(() => {
    if (lastEvent?.type === "NEW_NOTIFICATION") {
      loadUnreadCount();
    }
  }, [lastEvent, loadUnreadCount]);

  return (
    <Link
      href="/notifications"
      aria-label={`Notifications, ${unreadCount} unread`}
      className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-xl text-slate-600 transition hover:bg-slate-50"
    >
      <Bell></Bell>

      {unreadCount > 0 && (
        <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </Link>
  );
}