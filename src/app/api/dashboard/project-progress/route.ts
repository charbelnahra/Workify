import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    // Include owned and shared projects.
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

    if (projectIds.length === 0) {
      return NextResponse.json({
        projects: [],
        totalTasks: 0,
        completedTasks: 0,
        overallProgress: 0,
      });
    }

    // Aggregate task counts by project and status.
    const taskGroups = await prisma.task.groupBy({
      by: ["projectId", "status"],
      where: {
        projectId: { in: projectIds },
      },
      _count: {
        _all: true,
      },
    });

    const projectProgress = projects.map((project) => {
      const groups = taskGroups.filter(
        (group) => group.projectId === project.id,
      );

      const totalTasks = groups.reduce(
        (sum, group) => sum + group._count._all,
        0,
      );

      const completedTasks =
        groups.find((group) => group.status === "DONE")?._count._all ?? 0;

      return {
        id: project.id,
        name: project.name,
        totalTasks,
        completedTasks,
        progress:
          totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
      };
    });

    const totalTasks = projectProgress.reduce(
      (sum, project) => sum + project.totalTasks,
      0,
    );

    const completedTasks = projectProgress.reduce(
      (sum, project) => sum + project.completedTasks,
      0,
    );

    return NextResponse.json({
      projects: projectProgress,
      totalTasks,
      completedTasks,
      overallProgress:
        totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
    });
  } catch (error) {
    console.error("Project progress error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}
