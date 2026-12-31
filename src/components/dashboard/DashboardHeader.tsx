"use client";

import Link from "next/link";
import NotificationBell from "@/components/notifications/NotificationBell";
import { CalendarDays, LogOut, Moon, Sun, Menu } from "lucide-react";
import { useTheme } from "@/components/providers/ThemeProvider";

type DashboardHeaderProps = {
  user: {
    name: string;
    email: string;
    avatarUrl?: string | null;
  } | null;
  pageTitle: string;
  onLogout: () => void;
  loggingOut: boolean;
  onMenuClick: () => void;
};

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export default function DashboardHeader({
  user,
  pageTitle,
  onLogout,
  loggingOut,
  onMenuClick,
}: DashboardHeaderProps) {
  const { theme, toggleTheme } = useTheme();

  const actionButton =
    "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:bg-slate-700 dark:hover:text-indigo-400 sm:h-10 sm:w-10";

  return (
    <header className="sticky top-0 z-30 flex min-h-[68px] w-full items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 backdrop-blur-md transition-colors duration-200 dark:border-slate-700 dark:bg-slate-900/95 sm:min-h-[76px] sm:gap-4 sm:px-6 lg:px-10">
      {/* MOBILE MENU + PAGE TITLE */}
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open navigation menu"
          title="Open navigation menu"
          className={`${actionButton} md:hidden`}
        >
          <Menu size={20} />
        </button>
      </div>

      {/* HEADER ACTIONS */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
        {/* THEME */}
        <button
          type="button"
          onClick={toggleTheme}
          title={
            theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
          }
          aria-label={
            theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
          }
          className={actionButton}
        >
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>

        {/* CALENDAR */}
        <Link
          href="/calendar"
          title="Calendar"
          aria-label="Calendar"
          className={`${actionButton} gap-2 px-0 sm:w-auto sm:px-3`}
        >
          <CalendarDays size={18} />
          <span className="hidden text-sm font-semibold sm:inline">
            Calendar
          </span>
        </Link>

        {/* NOTIFICATIONS */}
        <div className="flex h-9 w-9 shrink-0 items-center justify-center sm:h-10 sm:w-10">
          <NotificationBell />
        </div>

        {/* PROFILE */}
        <Link
          href="/profile"
          title="View profile"
          aria-label="View profile"
          className="flex shrink-0 items-center gap-2 rounded-xl p-0.5 transition hover:bg-slate-100 dark:hover:bg-slate-800 sm:gap-3 sm:p-1.5"
        >
          <div className="hidden text-right lg:block">
            <p className="max-w-32 truncate text-sm font-semibold text-slate-700 dark:text-slate-200">
              {user?.name || "User"}
            </p>
            <p className="text-xs text-slate-400 dark:text-slate-500">
              Workspace member
            </p>
          </div>

          {user?.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={`${user.name}'s profile`}
              className="h-9 w-9 rounded-full object-cover ring-2 ring-transparent transition hover:ring-indigo-400 sm:h-10 sm:w-10"
            />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700 transition hover:ring-2 hover:ring-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-300 sm:h-10 sm:w-10">
              {getInitials(user?.name || "User")}
            </div>
          )}
        </Link>

        {/* LOGOUT */}
        <button
          type="button"
          onClick={onLogout}
          disabled={loggingOut}
          title={loggingOut ? "Logging out..." : "Log out"}
          aria-label="Log out"
          className={`${actionButton} hover:!border-red-200 hover:!bg-red-50 hover:!text-red-600 dark:hover:!border-red-900 dark:hover:!bg-red-950/40 dark:hover:!text-red-400 disabled:cursor-not-allowed disabled:opacity-50`}
        >
          {loggingOut ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
          ) : (
            <LogOut size={18} />
          )}
        </button>
      </div>
    </header>
  );
}
