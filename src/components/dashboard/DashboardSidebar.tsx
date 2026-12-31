"use client";

import Image from "next/image";
import Link from "next/link";
import {
  LayoutDashboard,
  ListTodo,
  Activity,
  CalendarDays,
  FolderKanban,
  Plus,
  LogOut,
  UserRound,
  X,
} from "lucide-react";

type DashboardSidebarProps = {
  user: {
    name: string;
    email: string;
    avatarUrl?: string | null;
  } | null;
  activePage: "overview" | "tasks" | "activity" | "calendar" | "projects";
  onCreateProject: () => void;
  onLogout: () => void;
  loggingOut: boolean;
  mobileOpen: boolean;
  onClose: () => void;
};

const navigation = [
  {
    label: "Overview",
    href: "/dashboard",
    icon: LayoutDashboard,
    key: "overview",
  },
  {
    label: "My Tasks",
    href: "/my-tasks",
    icon: ListTodo,
    key: "tasks",
  },
  {
    label: "Activity",
    href: "/activity",
    icon: Activity,
    key: "activity",
  },
  {
    label: "Calendar",
    href: "/calendar",
    icon: CalendarDays,
    key: "calendar",
  },
  {
    label: "My Projects",
    href: "/my-projects",
    icon: FolderKanban,
    key: "projects",
  },
] as const;

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export default function DashboardSidebar({
  user,
  activePage,
  onCreateProject,
  onLogout,
  loggingOut,
  mobileOpen,
  onClose,
}: DashboardSidebarProps) {
  const handleCreateProject = () => {
    onClose();
    onCreateProject();
  };

  const sidebarContent = (
    <>
      {/* LOGO */}
      <div className="flex h-[76px] shrink-0 items-center justify-between border-b border-white/10 px-6">
        <Link
          href="/dashboard"
          onClick={onClose}
          className="flex items-center gap-3"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl">
            <Image
              src="/favicon.svg"
              alt="Workify logo"
              width={28}
              height={28}
              priority
            />
          </div>

          <span className="translate-y-1 text-lg font-bold tracking-tight">
            Workify
          </span>
        </Link>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation"
          className="rounded-lg p-2 text-slate-300 transition hover:bg-white/10 hover:text-white md:hidden"
        >
          <X size={20} />
        </button>
      </div>

      {/* NAVIGATION */}
      <div className="flex-1 overflow-y-auto px-4 py-7">
        <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[2px] text-slate-400">
          Workspace
        </p>

        <nav className="space-y-1">
          {navigation.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.key;

            return (
              <Link
                key={item.key}
                href={item.href}
                onClick={onClose}
                className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${
                  isActive
                    ? "bg-indigo-500/20 font-semibold text-white"
                    : "font-medium text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon size={19} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* PROJECT ACTIONS */}
        <div className="mt-9 flex items-center justify-between px-3">
          <p className="text-[10px] font-bold uppercase tracking-[2px] text-slate-400">
            Your workspace
          </p>

          <button
            type="button"
            onClick={handleCreateProject}
            className="rounded-md text-slate-300 transition hover:text-white"
            title="Create project"
            aria-label="Create project"
          >
            <Plus size={20} />
          </button>
        </div>

        <Link
          href="/my-projects"
          onClick={onClose}
          className="mt-3 flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
        >
          <FolderKanban size={19} />
          All projects
        </Link>
      </div>

      {/* MOBILE ACCOUNT ACTIONS */}
      <div className="shrink-0 border-t border-white/10 p-4 md:hidden">
        <div className="mb-3 flex items-center gap-3 px-2">
          {user?.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={`${user.name}'s profile`}
              className="h-10 w-10 rounded-full object-cover"
            />
          ) : (
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-500/20 text-sm font-bold text-indigo-200">
              {getInitials(user?.name || "User")}
            </div>
          )}

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">
              {user?.name || "User"}
            </p>
            <p className="truncate text-xs text-slate-400">
              {user?.email || ""}
            </p>
          </div>
        </div>

        <Link
          href="/profile"
          onClick={onClose}
          className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
        >
          <UserRound size={19} />
          My Profile
        </Link>

        <button
          type="button"
          onClick={onLogout}
          disabled={loggingOut}
          className="mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-red-300 transition hover:bg-red-500/10 hover:text-red-200 disabled:opacity-50"
        >
          {loggingOut ? (
            <span className="h-[19px] w-[19px] animate-spin rounded-full border-2 border-current border-t-transparent" />
          ) : (
            <LogOut size={19} />
          )}
          {loggingOut ? "Logging out..." : "Log out"}
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* DESKTOP SIDEBAR */}
      <aside className="hidden w-[250px] shrink-0 flex-col bg-[#202C45] text-white md:flex">
        {sidebarContent}
      </aside>

      {/* MOBILE DRAWER */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[60] md:hidden">
          <button
            type="button"
            aria-label="Close navigation overlay"
            onClick={onClose}
            className="absolute inset-0 h-full w-full bg-black/50 backdrop-blur-[2px]"
          />

          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            className="absolute inset-y-0 left-0 flex w-[min(85vw,300px)] flex-col bg-[#202C45] text-white shadow-2xl"
          >
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
