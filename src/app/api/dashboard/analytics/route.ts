import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const userId = getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json(
        { message: "Unauthorized. Please log in." },
        { status: 401 },
      );
    }

    const projects = await prisma.project.findMany({
      where: {
        members: {
          some: { userId },
        },
      },
      select: {
        id: true,
        name: true,
        tasks: {
          select: {
            id: true,
            status: true,
            dueDate: true,
            priority: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    const tasks = projects.flatMap((project) => project.tasks);
    const now = new Date();

    const totalTasks = tasks.length;
    const completedTasks = tasks.filter(
      (task) => task.status === "DONE",
    ).length;
    const inProgressTasks = tasks.filter(
      (task) => task.status === "IN_PROGRESS",
    ).length;
    const pendingTasks = tasks.filter((task) => task.status === "TODO").length;

    const overdueTasks = tasks.filter(
      (task) =>
        task.status !== "DONE" && task.dueDate !== null && task.dueDate < now,
    ).length;

    const completionRate =
      totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);

    const priorityCounts = {
      LOW: tasks.filter((task) => task.priority === "LOW").length,
      MEDIUM: tasks.filter((task) => task.priority === "MEDIUM").length,
      HIGH: tasks.filter((task) => task.priority === "HIGH").length,
      URGENT: tasks.filter((task) => task.priority === "URGENT").length,
    };

    const projectProgress = projects.map((project) => {
      const projectTasks = project.tasks;
      const completed = projectTasks.filter(
        (task) => task.status === "DONE",
      ).length;

      return {
        id: project.id,
        name: project.name,
        totalTasks: projectTasks.length,
        completedTasks: completed,
        completionRate:
          projectTasks.length === 0
            ? 0
            : Math.round((completed / projectTasks.length) * 100),
      };
    });

    return NextResponse.json({
      analytics: {
        totalProjects: projects.length,
        totalTasks,
        completedTasks,
        inProgressTasks,
        pendingTasks,
        overdueTasks,
        completionRate,
        priorityCounts,
        projectProgress,
      },
    });
  } catch (error) {
    console.error("Dashboard analytics error:", error);

    return NextResponse.json(
      { message: "Failed to retrieve dashboard analytics." },
      { status: 500 },
    );
  }
}
