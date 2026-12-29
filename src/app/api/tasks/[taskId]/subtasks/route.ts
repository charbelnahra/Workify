import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";
import { broadcastToProject, broadcastToUser } from "@/websocket/events";

const taskIdSchema = z.string().uuid();

const createSubtaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(5000).nullable().optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
  assigneeId: z.string().uuid().nullable().optional(),
  dueDate: z.string().nullable().optional(),
});

type RouteContext = {
  params: Promise<{
    taskId: string;
  }>;
};

// GET: Retrieve all subtasks belonging to a parent task.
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

    const parentTask = await prisma.task.findFirst({
      where: {
        id: taskId,
        parentTaskId: null,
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
      select: {
        id: true,
        title: true,
        projectId: true,
      },
    });

    if (!parentTask) {
      return NextResponse.json(
        { message: "Task not found or access denied" },
        { status: 404 },
      );
    }

    const subtasks = await prisma.task.findMany({
      where: {
        parentTaskId: taskId,
        projectId: parentTask.projectId,
      },
      include: {
        assignee: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        creator: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    });

    const completedCount = subtasks.filter(
      (subtask) => subtask.status === "DONE",
    ).length;

    return NextResponse.json({
      message: "Subtasks retrieved successfully",
      subtasks,
      progress: {
        total: subtasks.length,
        completed: completedCount,
        percentage:
          subtasks.length === 0
            ? 0
            : Math.round((completedCount / subtasks.length) * 100),
      },
    });
  } catch (error) {
    console.error("Get subtasks error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}

// POST: Create a new subtask.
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
    const validation = createSubtaskSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          message: "Validation failed",
          errors: validation.error.flatten(),
        },
        { status: 400 },
      );
    }

    const data = validation.data;

    if (
      data.dueDate !== undefined &&
      data.dueDate !== null &&
      Number.isNaN(new Date(data.dueDate).getTime())
    ) {
      return NextResponse.json(
        { message: "Invalid due date" },
        { status: 400 },
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const parentTask = await tx.task.findFirst({
        where: {
          id: taskId,
          parentTaskId: null,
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
        select: {
          id: true,
          title: true,
          projectId: true,
        },
      });

      if (!parentTask) {
        return { error: "TASK_NOT_FOUND" as const };
      }

      // Ensure the assignee belongs to the same project.
      if (data.assigneeId) {
        const membership = await tx.projectMember.findUnique({
          where: {
            projectId_userId: {
              projectId: parentTask.projectId,
              userId: data.assigneeId,
            },
          },
        });

        if (!membership) {
          return { error: "INVALID_ASSIGNEE" as const };
        }
      }

      // Add the new subtask at the end of the list.
      const position = await tx.task.count({
        where: {
          parentTaskId: taskId,
        },
      });

      const subtask = await tx.task.create({
        data: {
          title: data.title,
          description: data.description,
          priority: data.priority ?? "MEDIUM",
          assigneeId: data.assigneeId ?? null,
          dueDate:
            data.dueDate === undefined || data.dueDate === null
              ? null
              : new Date(data.dueDate),
          position,
          projectId: parentTask.projectId,
          parentTaskId: parentTask.id,
          createdById: userId,
        },
        include: {
          assignee: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          creator: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      });

      const activity = await tx.taskActivity.create({
        data: {
          taskId: parentTask.id,
          userId,
          action: "SUBTASK_CREATED",
          details: {
            subtaskId: subtask.id,
            title: subtask.title,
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

      let notification = null;

      if (data.assigneeId && data.assigneeId !== userId) {
        notification = await tx.notification.create({
          data: {
            type: "TASK_ASSIGNED",
            message: `You were assigned the subtask "${subtask.title}"`,
            recipientId: data.assigneeId,
            actorId: userId,
            taskId: subtask.id,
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
      }

      return {
        subtask,
        activity,
        notification,
        projectId: parentTask.projectId,
        parentTaskId: parentTask.id,
      };
    });

    if ("error" in result) {
      if (result.error === "INVALID_ASSIGNEE") {
        return NextResponse.json(
          { message: "Assignee must be a project member" },
          { status: 400 },
        );
      }

      return NextResponse.json(
        { message: "Parent task not found or access denied" },
        { status: 404 },
      );
    }

    // Notify project members about the new subtask.
    broadcastToProject(result.projectId, {
      type: "SUBTASK_CREATED",
      projectId: result.projectId,
      parentTaskId: result.parentTaskId,
      subtask: result.subtask,
      createdBy: userId,
    });

    // Broadcast the activity to the project.
    broadcastToProject(result.projectId, {
      type: "TASK_ACTIVITY_CREATED",
      projectId: result.projectId,
      taskId: result.parentTaskId,
      activity: result.activity,
    });

    // Notify the newly assigned member.
    if (result.notification && data.assigneeId) {
      broadcastToUser(data.assigneeId, {
        type: "NEW_NOTIFICATION",
        notification: result.notification,
      });
    }

    return NextResponse.json(
      {
        message: "Subtask created successfully",
        subtask: result.subtask,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Create subtask error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}
