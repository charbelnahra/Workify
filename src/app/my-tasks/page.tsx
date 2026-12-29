import WorkspaceLayout from "@/components/dashboard/WorkspaceLayout";
import MyTasksOverview from "@/components/dashboard/MyTasksOverview";
import MyPriorityTasks from "@/components/dashboard/MyPriorityTasks";

export default function MyTasksPage() {
  return (
    <WorkspaceLayout>
      <div className="space-y-6 text-[var(--foreground)]">
        <MyTasksOverview />
        <MyPriorityTasks />
      </div>
    </WorkspaceLayout>
  );
}
