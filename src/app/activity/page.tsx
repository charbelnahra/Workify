import type { Metadata } from "next";
import WorkspaceLayout from "@/components/dashboard/WorkspaceLayout";
import RecentActivity from "@/components/dashboard/RecentActivity";
import WeeklyActivity from "@/components/dashboard/WeeklyActivity";

export const metadata: Metadata = {
  title: "Activity",
};

export default function ActivityPage() {
  return (
    <WorkspaceLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#202C45] dark:text-slate-100">
            Activity
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Follow your team's progress and stay informed about project updates.
          </p>
        </div>

        <WeeklyActivity />
        <RecentActivity />
      </div>
    </WorkspaceLayout>
  );
}
