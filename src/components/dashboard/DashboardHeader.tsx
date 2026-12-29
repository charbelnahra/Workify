"use client";

import Link from "next/link";
import NotificationBell from "@/components/notifications/NotificationBell";
import { CalendarDays, LogOut, UserRound, Moon, Sun } from "lucide-react";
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
}: DashboardHeaderProps) {
  const { theme, toggleTheme } = useTheme();
  return (
    <header className="flex h-[76px] items-center justify-between border-b border-slate-200 bg-white px-5 transition-colors duration-200 dark:border-slate-700 dark:bg-slate-900 sm:px-8 lg:px-10">
      <div></div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={toggleTheme}
          title={
            theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
          }
          aria-label={
            theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
          }
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] transition hover:border-indigo-500/50 hover:bg-indigo-500/10 hover:text-indigo-500"
        >
          {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
        </button>

        <Link
          href="/calendar"
          className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300 dark:hover:border-indigo-400 dark:hover:bg-slate-800 dark:hover:text-indigo-400"
        >
          <CalendarDays size={17} />
          <span className="hidden sm:inline">Calendar</span>
        </Link>

        <NotificationBell />

        <Link
          href="/profile"
          className="flex items-center gap-3 rounded-xl p-1.5 transition hover:bg-slate-100 dark:hover:bg-slate-800"
          title="View profile"
          aria-label="View profile"
        >
          <div className="hidden text-right sm:block">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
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
              className="h-10 w-10 rounded-full object-cover ring-2 ring-transparent transition hover:ring-indigo-400"
            />
          ) : (
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700 transition hover:ring-2 hover:ring-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-300">
              {getInitials(user?.name || "User")}
            </div>
          )}
        </Link>

        <button
          onClick={onLogout}
          disabled={loggingOut}
          title="Log out"
          aria-label="Log out"
          className="hidden rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 md:block"
        >
          <LogOut size={17} />
        </button>
      </div>
    </header>
  );
}
