import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";
import { createCommentSchema } from "@/lib/validations/comment";
import { broadcastToProject, broadcastToUser } from "@/websocket/events";

const taskIdSchema = z.string().uuid();

type RouteContext = {
  params: Promise<{
    taskId: string;
  }>;
};

// GET: Retrieve comments
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { taskId } = await context.params;

    if (!taskIdSchema.safeParse(taskId).success) {
      return NextResponse.json({ message: "Invalid task ID" }, { status: 400 });
    }

    const task = await prisma.task.findFirst({
      where: {
        id: taskId,
        project: {
          members: {
            some: { userId },
          },
        },
      },
    });

    if (!task) {
      return NextResponse.json(
        { message: "Task not found or access denied" },
        { status: 404 },
      );
    }

    const comments = await prisma.comment.findMany({
      where: { taskId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: {
        createdAt: "asc",
      },
    });

    return NextResponse.json({
      message: "Comments retrieved successfully",
      comments,
    });
  } catch (error) {
    console.error("Get comments error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}

// POST: Create a comment and automatically record activity
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { taskId } = await context.params;

    if (!taskIdSchema.safeParse(taskId).success) {
      return NextResponse.json({ message: "Invalid task ID" }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    const validation = createCommentSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          message: "Validation failed",
          errors: validation.error.flatten(),
        },
        { status: 400 },
      );
    }

    // Create comment, activity, and notifications in one transaction.
    const result = await prisma.$transaction(async (tx) => {
      const task = await tx.task.findFirst({
        where: {
          id: taskId,
          project: {
            members: {
              some: { userId },
            },
          },
        },
      });

      if (!task) {
        return { error: "TASK_NOT_FOUND" as const };
      }

      const comment = await tx.comment.create({
        data: {
          content: validation.data.content,
          taskId,
          userId,
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      // Automatically create activity.
      const activity = await tx.taskActivity.create({
        data: {
          taskId,
          userId,
          action: "COMMENT_ADDED",
          details: {
            commentId: comment.id,
            content: comment.content,
          },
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

      // Notify task creator and assignee, excluding commenter.
      const recipientIds = [
        ...new Set(
          [task.createdById, task.assigneeId].filter(
            (id): id is string => id !== null && id !== userId,
          ),
        ),
      ];

      const notifications = [];

      for (const recipientId of recipientIds) {
        const notification = await tx.notification.create({
          data: {
            type: "NEW_COMMENT",
            message: `${comment.user.name} commented on "${task.title}"`,
            recipientId,
            actorId: userId,
            taskId,
            commentId: comment.id,
          },
          include: {
            actor: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
            task: {
              select: {
                id: true,
                title: true,
              },
            },
          },
        });

        notifications.push(notification);
      }

      return {
        task,
        comment,
        activity,
        notifications,
      };
    });

    if ("error" in result) {
      return NextResponse.json(
        { message: "Task not found or access denied" },
        { status: 404 },
      );
    }

    // Broadcast new comment.
    broadcastToProject(result.task.projectId, {
      type: "NEW_COMMENT",
      projectId: result.task.projectId,
      taskId,
      comment: result.comment,
    });

    // Broadcast activity.
    broadcastToProject(result.task.projectId, {
      type: "TASK_ACTIVITY_CREATED",
      projectId: result.task.projectId,
      taskId,
      activity: result.activity,
    });

    // Deliver notifications.
    for (const notification of result.notifications) {
      broadcastToUser(notification.recipientId, {
        type: "NEW_NOTIFICATION",
        notification,
      });
    }

    return NextResponse.json(
      {
        message: "Comment added successfully",
        comment: result.comment,
        activity: result.activity,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Create comment error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}
