"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import DashboardSidebar from "@/components/dashboard/DashboardSidebar";
import DashboardHeader from "@/components/dashboard/DashboardHeader";

type User = {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
  bio?: string | null;
};

type WorkspaceContextType = {
  user: User | null;
};

const WorkspaceContext = createContext<WorkspaceContextType>({
  user: null,
});

export function useWorkspace() {
  return useContext(WorkspaceContext);
}

const pageConfig: Record<
  string,
  {
    title: string;
    activePage: "overview" | "tasks" | "activity" | "calendar" | "projects";
  }
> = {
  "/dashboard": { title: "Overview", activePage: "overview" },
  "/my-tasks": { title: "My Tasks", activePage: "tasks" },
  "/activity": { title: "Activity", activePage: "activity" },
  "/calendar": { title: "Calendar", activePage: "calendar" },
  "/my-projects": { title: "My Projects", activePage: "projects" },
};

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentPage = pageConfig[pathname] || {
    title: pathname === "/profile" ? "My Profile" : "Workspace",
    activePage: "overview" as const,
  };

  // Close mobile navigation whenever the route changes.
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  // Prevent background scrolling while the mobile drawer is open.
  useEffect(() => {
    document.body.style.overflow = mobileMenuOpen ? "hidden" : "";

    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    let cancelled = false;

    async function loadUser() {
      try {
        const response = await fetch("/api/users/me", {
          credentials: "include",
          cache: "no-store",
        });

        if (response.status === 401) {
          window.location.href = "/";
          return;
        }

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || "Failed to load your account.");
        }

        if (!cancelled) {
          setUser(result.user);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Something went wrong.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadUser();

    return () => {
      cancelled = true;
    };
  }, [pathname]);

  async function handleLogout() {
    setError("");
    setLoggingOut(true);

    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Logout failed.");
      }

      window.location.href = "/";
    } catch {
      setError("Could not log out. Please try again.");
      setLoggingOut(false);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--background)]">
        <div className="flex flex-col items-center gap-4">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />
          <p className="text-sm font-medium text-slate-500">
            Preparing your workspace...
          </p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--background)] p-5">
        <p className="text-sm font-medium text-red-600">
          {error || "Unable to load your workspace."}
        </p>
      </main>
    );
  }

  return (
    <WorkspaceContext.Provider value={{ user }}>
      <main className="min-h-screen bg-[var(--background)] text-[var(--foreground)] transition-colors duration-200">
        <div className="flex min-h-screen w-full">
          <DashboardSidebar
            user={user}
            activePage={currentPage.activePage}
            onCreateProject={() => {
              window.location.href = "/my-projects?create=1";
            }}
            onLogout={handleLogout}
            loggingOut={loggingOut}
            mobileOpen={mobileMenuOpen}
            onClose={() => setMobileMenuOpen(false)}
          />

          <div className="min-w-0 flex-1">
            <DashboardHeader
              user={user}
              pageTitle={currentPage.title}
              onLogout={handleLogout}
              loggingOut={loggingOut}
              onMenuClick={() => setMobileMenuOpen(true)}
            />

            {error && (
              <div className="mx-5 mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 sm:mx-8 lg:mx-10">
                {error}
              </div>
            )}

            <div className="mx-auto w-full max-w-[1400px] min-w-0 px-4 pt-3 pb-5 sm:px-6 sm:pt-4 sm:pb-7 lg:px-10 lg:pt-5 lg:pb-10">
              {children}
            </div>
          </div>
        </div>
      </main>
    </WorkspaceContext.Provider>
  );
}
