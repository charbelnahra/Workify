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
}: DashboardSidebarProps) {
  return (
    <aside className="hidden w-[250px] shrink-0 flex-col bg-[#202C45] text-white md:flex">
      {/* LOGO */}
      <Link
        href="/dashboard"
        className="flex h-[76px] items-center gap-3 border-b border-white/10 px-7"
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

      {/* NAVIGATION */}
      <div className="flex-1 px-4 py-7">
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
            onClick={onCreateProject}
            className="rounded-md text-slate-300 transition hover:text-white"
            title="Create project"
            aria-label="Create project"
          >
            <Plus size={20} />
          </button>
        </div>

        <Link
          href="/my-projects"
          className="mt-3 flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
        >
          <FolderKanban size={19} />
          All projects
        </Link>
      </div>
    </aside>
  );
}
