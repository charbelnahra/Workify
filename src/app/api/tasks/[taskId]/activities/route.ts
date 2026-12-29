import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";
import { broadcastToProject } from "@/websocket/events";
import { Prisma } from "@prisma/client";

import { z } from "zod";

type RouteContext = {
  params: Promise<{ taskId: string }>;
};

const activitySchema = z.object({
  action: z.enum([
    "TASK_CREATED",
    "TASK_UPDATED",
    "STATUS_CHANGED",
    "PRIORITY_CHANGED",
    "ASSIGNEE_CHANGED",
    "DUE_DATE_CHANGED",
    "COMMENT_ADDED",
    "ATTACHMENT_UPLOADED",
    "ATTACHMENT_DELETED",
    "LABEL_ADDED",
    "LABEL_REMOVED",
  ]),
  details: z.record(z.string(), z.unknown()).optional(),
});

async function getAccessibleTask(taskId: string, userId: string) {
  return prisma.task.findFirst({
    where: {
      id: taskId,
      project: {
        members: {
          some: { userId },
        },
      },
    },
    select: {
      id: true,
      title: true,
      projectId: true,
    },
  });
}

// GET: Retrieve task activity history
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { taskId } = await context.params;

    const task = await getAccessibleTask(taskId, userId);

    if (!task) {
      return NextResponse.json(
        { message: "Task not found or access denied" },
        { status: 404 },
      );
    }

    const activities = await prisma.taskActivity.findMany({
      where: { taskId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return NextResponse.json({ activities });
  } catch (error) {
    console.error("Get task activities error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}

// POST: Create a task activity
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { taskId } = await context.params;

    const task = await getAccessibleTask(taskId, userId);

    if (!task) {
      return NextResponse.json(
        { message: "Task not found or access denied" },
        { status: 404 },
      );
    }

    const body = await request.json();
    const validation = activitySchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          message: "Invalid activity data",
          errors: validation.error.flatten(),
        },
        { status: 400 },
      );
    }

    const activity = await prisma.taskActivity.create({
      data: {
        taskId,
        userId,
        action: validation.data.action,
        details: validation.data.details
          ? (validation.data.details as Prisma.InputJsonValue)
          : undefined,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    broadcastToProject(task.projectId, {
      type: "TASK_ACTIVITY_CREATED",
      projectId: task.projectId,
      taskId,
      activity,
    });

    return NextResponse.json(
      {
        message: "Activity recorded successfully",
        activity,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Create task activity error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}
