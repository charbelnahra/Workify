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

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const endOfNextWeek = new Date(startOfToday);
    endOfNextWeek.setDate(endOfNextWeek.getDate() + 7);
    endOfNextWeek.setMilliseconds(endOfNextWeek.getMilliseconds() - 1);

    const taskSelect = {
      id: true,
      title: true,
      status: true,
      priority: true,
      dueDate: true,
      project: {
        select: {
          id: true,
          name: true,
        },
      },
    } as const;

    const [myTasks, upcomingTasks, overdueTasks, recentActivities] =
      await Promise.all([
        // Tasks assigned to the current user that are not completed.
        prisma.task.findMany({
          where: {
            assigneeId: userId,
            status: { not: "DONE" },
          },
          select: taskSelect,
          orderBy: [{ dueDate: "asc" }, { updatedAt: "desc" }],
          take: 6,
        }),

        // Tasks due today or within the next 7 days.
        prisma.task.findMany({
          where: {
            assigneeId: userId,
            status: { not: "DONE" },
            dueDate: {
              gte: startOfToday,
              lte: endOfNextWeek,
            },
          },
          select: taskSelect,
          orderBy: {
            dueDate: "asc",
          },
          take: 6,
        }),

        // Tasks overdue before the start of today.
        prisma.task.findMany({
          where: {
            assigneeId: userId,
            status: { not: "DONE" },
            dueDate: {
              lt: startOfToday,
            },
          },
          select: taskSelect,
          orderBy: {
            dueDate: "asc",
          },
          take: 6,
        }),

        // Recent activity across owned and shared projects.
        prisma.taskActivity.findMany({
          where: {
            task: {
              project: {
                OR: [
                  { ownerId: userId },
                  {
                    members: {
                      some: { userId },
                    },
                  },
                ],
              },
            },
          },
          select: {
            id: true,
            action: true,
            details: true,
            createdAt: true,
            user: {
              select: {
                id: true,
                name: true,
              },
            },
            task: {
              select: {
                id: true,
                title: true,
                project: {
                  select: {
                    id: true,
                    name: true,
                  },
                },
              },
            },
          },
          orderBy: {
            createdAt: "desc",
          },
          take: 8,
        }),
      ]);

    return NextResponse.json({
      overview: {
        myTasks,
        upcomingTasks,
        overdueTasks,
        recentActivities,
      },
    });
  } catch (error) {
    console.error("Dashboard overview error:", error);

    return NextResponse.json(
      { message: "Failed to retrieve dashboard overview." },
      { status: 500 },
    );
  }
}
