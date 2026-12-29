import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json(
        { message: "Unauthorized. Please log in." },
        { status: 401 },
      );
    }

    // Include projects owned by the user or shared with them.
    const projects = await prisma.project.findMany({
      where: {
        OR: [
          { ownerId: userId },
          {
            members: {
              some: { userId },
            },
          },
        ],
      },
      select: {
        id: true,
        name: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    const projectIds = projects.map((project) => project.id);
    const now = new Date();

    // Avoid unnecessary task queries when the user has no projects.
    if (projectIds.length === 0) {
      return NextResponse.json({
        analytics: {
          totalProjects: 0,
          totalTasks: 0,
          completedTasks: 0,
          inProgressTasks: 0,
          pendingTasks: 0,
          overdueTasks: 0,
          completionRate: 0,
          priorityCounts: {
            LOW: 0,
            MEDIUM: 0,
            HIGH: 0,
            URGENT: 0,
          },
          projectProgress: [],
        },
      });
    }

    // Fetch aggregated task statistics.
    const [statusCounts, priorityGroups, projectStatusGroups, overdueTasks] =
      await Promise.all([
        prisma.task.groupBy({
          by: ["status"],
          where: {
            projectId: { in: projectIds },
          },
          _count: {
            _all: true,
          },
        }),

        prisma.task.groupBy({
          by: ["priority"],
          where: {
            projectId: { in: projectIds },
          },
          _count: {
            _all: true,
          },
        }),

        prisma.task.groupBy({
          by: ["projectId", "status"],
          where: {
            projectId: { in: projectIds },
          },
          _count: {
            _all: true,
          },
        }),

        prisma.task.count({
          where: {
            projectId: { in: projectIds },
            status: { not: "DONE" },
            dueDate: {
              not: null,
              lt: now,
            },
          },
        }),
      ]);

    const getStatusCount = (status: "TODO" | "IN_PROGRESS" | "DONE") =>
      statusCounts.find((item) => item.status === status)?._count._all ?? 0;

    const completedTasks = getStatusCount("DONE");
    const inProgressTasks = getStatusCount("IN_PROGRESS");
    const pendingTasks = getStatusCount("TODO");

    const totalTasks = completedTasks + inProgressTasks + pendingTasks;

    const completionRate =
      totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);

    const priorityCounts = {
      LOW:
        priorityGroups.find((item) => item.priority === "LOW")?._count._all ??
        0,
      MEDIUM:
        priorityGroups.find((item) => item.priority === "MEDIUM")?._count
          ._all ?? 0,
      HIGH:
        priorityGroups.find((item) => item.priority === "HIGH")?._count._all ??
        0,
      URGENT:
        priorityGroups.find((item) => item.priority === "URGENT")?._count
          ._all ?? 0,
    };

    // Calculate progress separately for each project.
    const projectProgress = projects.map((project) => {
      const groups = projectStatusGroups.filter(
        (item) => item.projectId === project.id,
      );

      const projectCompleted =
        groups.find((item) => item.status === "DONE")?._count._all ?? 0;

      const projectTotal = groups.reduce(
        (total, item) => total + item._count._all,
        0,
      );

      return {
        id: project.id,
        name: project.name,
        totalTasks: projectTotal,
        completedTasks: projectCompleted,
        completionRate:
          projectTotal === 0
            ? 0
            : Math.round((projectCompleted / projectTotal) * 100),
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
