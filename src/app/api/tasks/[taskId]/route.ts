import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";
import { broadcastToUser, broadcastToProject } from "@/websocket/events";
import { updateTaskSchema } from "@/lib/validations/tasks";

const taskIdSchema = z.string().uuid();

type RouteContext = {
  params: Promise<{
    taskId: string;
  }>;
};

// GET: Retrieve one task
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
      include: {
        project: {
          select: {
            id: true,
            name: true,
          },
        },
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
            email: true,
          },
        },
        comments: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
              },
            },
          },
          orderBy: {
            createdAt: "asc",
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

    return NextResponse.json({
      message: "Task retrieved successfully",
      task,
    });
  } catch (error) {
    console.error("Get task error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}

// PATCH: Update task and automatically record activities
export async function PATCH(request: NextRequest, context: RouteContext) {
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
    const validation = updateTaskSchema.safeParse(body);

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

    const result = await prisma.$transaction(async (tx) => {
      const existingTask = await tx.task.findFirst({
        where: {
          id: taskId,
          project: {
            members: {
              some: { userId },
            },
          },
        },
      });

      if (!existingTask) {
        return { error: "TASK_NOT_FOUND" as const };
      }

      // Make sure the new assignee belongs to this project.
      if (data.assigneeId) {
        const assigneeMembership = await tx.projectMember.findUnique({
          where: {
            projectId_userId: {
              projectId: existingTask.projectId,
              userId: data.assigneeId,
            },
          },
        });

        if (!assigneeMembership) {
          return { error: "INVALID_ASSIGNEE" as const };
        }
      }

      // Update only if the user is still a project member.
     const updateResult = await tx.task.updateMany({
  where: {
    id: taskId,
    project: {
      members: {
        some: { userId },
      },
    },
  },
  data: {
    title: data.title,
    description: data.description,
    status: data.status,
    priority: data.priority,
    assigneeId: data.assigneeId,
    dueDate:
      data.dueDate === undefined
        ? undefined
        : data.dueDate === null
          ? null
          : new Date(data.dueDate),

    startDate:
      data.startDate === undefined
        ? undefined
        : data.startDate === null
          ? null
          : new Date(data.startDate),
  },
});

if (updateResult.count === 0) {
  return { error: "TASK_NOT_FOUND" as const };
}
      // Reorder tasks when their status or position changes.
      const newStatus = data.status ?? existingTask.status;

      if (newStatus !== existingTask.status || data.position !== undefined) {
        // If the task changes columns, close the gap in its old column.
        if (newStatus !== existingTask.status) {
          const oldColumnTasks = await tx.task.findMany({
            where: {
              projectId: existingTask.projectId,
              status: existingTask.status,
              id: { not: taskId },
            },
            orderBy: [{ position: "asc" }, { createdAt: "asc" }],
            select: { id: true },
          });

          for (const [index, task] of oldColumnTasks.entries()) {
            await tx.task.update({
              where: { id: task.id },
              data: { position: index },
            });
          }
        }

        // Get the destination column without the moved task.
        const destinationTasks = await tx.task.findMany({
          where: {
            projectId: existingTask.projectId,
            status: newStatus,
            id: { not: taskId },
          },
          orderBy: [{ position: "asc" }, { createdAt: "asc" }],
          select: { id: true },
        });

        // Use the requested position, or append when changing columns.
        const requestedPosition =
          data.position ??
          (newStatus !== existingTask.status
            ? destinationTasks.length
            : existingTask.position);

        const safePosition = Math.max(
          0,
          Math.min(requestedPosition, destinationTasks.length),
        );

        // Insert the moved task at the requested position.
        const reorderedTasks = [...destinationTasks];
        reorderedTasks.splice(safePosition, 0, { id: taskId });

        // Save the new positions.
        for (const [index, task] of reorderedTasks.entries()) {
          await tx.task.update({
            where: { id: task.id },
            data: { position: index },
          });
        }
      }

      const updatedTask = await tx.task.findUniqueOrThrow({
        where: { id: taskId },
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
              email: true,
            },
          },
        },
      });

      // Prepare activity records only for fields that actually changed.
      const activityInputs: {
        action: string;
        details: Prisma.InputJsonValue;
      }[] = [];

      // Title and description changes.
      const generalChanges: Record<
        string,
        { from: string | null; to: string | null }
      > = {};

      if (data.title !== undefined && data.title !== existingTask.title) {
        generalChanges.title = {
          from: existingTask.title,
          to: updatedTask.title,
        };
      }

      if (
        data.description !== undefined &&
        data.description !== existingTask.description
      ) {
        generalChanges.description = {
          from: existingTask.description,
          to: updatedTask.description,
        };
      }

      if (Object.keys(generalChanges).length > 0) {
        activityInputs.push({
          action: "TASK_UPDATED",
          details: generalChanges as Prisma.InputJsonValue,
        });
      }

      // Status change.
      if (existingTask.status !== updatedTask.status) {
        activityInputs.push({
          action: "STATUS_CHANGED",
          details: {
            from: existingTask.status,
            to: updatedTask.status,
          },
        });
      }

      // Priority change.
      if (existingTask.priority !== updatedTask.priority) {
        activityInputs.push({
          action: "PRIORITY_CHANGED",
          details: {
            from: existingTask.priority,
            to: updatedTask.priority,
          },
        });
      }

      // Assignee change.
      if (existingTask.assigneeId !== updatedTask.assigneeId) {
        activityInputs.push({
          action: "ASSIGNEE_CHANGED",
          details: {
            from: existingTask.assigneeId,
            to: updatedTask.assigneeId,
          },
        });
      }

      // Due date change.
      const oldDueDate = existingTask.dueDate?.toISOString() ?? null;
      const newDueDate = updatedTask.dueDate?.toISOString() ?? null;

      if (oldDueDate !== newDueDate) {
        activityInputs.push({
          action: "DUE_DATE_CHANGED",
          details: {
            from: oldDueDate,
            to: newDueDate,
          },
        });
      }

      // Save all activity records in the same transaction.
      const activities = await Promise.all(
        activityInputs.map((activity) =>
          tx.taskActivity.create({
            data: {
              taskId,
              userId,
              action: activity.action,
              details: activity.details,
            },
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          }),
        ),
      );

      let notification = null;

      // Notify only when a different member is newly assigned.
      if (
        data.assigneeId &&
        data.assigneeId !== existingTask.assigneeId &&
        data.assigneeId !== userId
      ) {
        notification = await tx.notification.create({
          data: {
            type: "TASK_ASSIGNED",
            message: `You were assigned the task "${updatedTask.title}"`,
            recipientId: data.assigneeId,
            actorId: userId,
            taskId: updatedTask.id,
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
        task: updatedTask,
        existingTask,
        notification,
        activities,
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
        { message: "Task not found or access denied" },
        { status: 404 },
      );
    }

    // Broadcast the updated task.
    broadcastToProject(result.task.projectId, {
      type: "TASK_UPDATED",
      projectId: result.task.projectId,
      task: result.task,
      updatedBy: userId,
    });

    // Broadcast movement only if the status actually changed.
    if (result.task.status !== result.existingTask.status) {
      broadcastToProject(result.task.projectId, {
        type: "TASK_MOVED",
        projectId: result.task.projectId,
        taskId: result.task.id,
        oldStatus: result.existingTask.status,
        newStatus: result.task.status,
        task: result.task,
        updatedBy: userId,
      });
    }

    // Broadcast each newly created activity.
    for (const activity of result.activities) {
      broadcastToProject(result.task.projectId, {
        type: "TASK_ACTIVITY_CREATED",
        projectId: result.task.projectId,
        taskId: result.task.id,
        activity,
      });
    }

    // Deliver the new assignment notification.
    if (result.notification && data.assigneeId) {
      broadcastToUser(data.assigneeId, {
        type: "NEW_NOTIFICATION",
        notification: result.notification,
      });
    }

    return NextResponse.json({
      message: "Task updated successfully",
      task: result.task,
      activities: result.activities,
    });
  } catch (error) {
    console.error("Update task error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}

// DELETE: Delete task and reorder remaining tasks
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { taskId } = await context.params;

    if (!taskIdSchema.safeParse(taskId).success) {
      return NextResponse.json({ message: "Invalid task ID" }, { status: 400 });
    }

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
        select: {
          id: true,
          title: true,
          projectId: true,
          status: true,
        },
      });

      if (!task) return null;

      const deleted = await tx.task.deleteMany({
        where: {
          id: taskId,
          project: {
            members: {
              some: { userId },
            },
          },
        },
      });

      if (deleted.count === 0) return null;

      // Reorder the remaining tasks in the same column.
      const remainingTasks = await tx.task.findMany({
        where: {
          projectId: task.projectId,
          status: task.status,
        },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: { id: true },
      });

      for (const [index, remainingTask] of remainingTasks.entries()) {
        await tx.task.update({
          where: { id: remainingTask.id },
          data: { position: index },
        });
      }

      return task;
    });

    if (!result) {
      return NextResponse.json(
        { message: "Task not found or access denied" },
        { status: 404 },
      );
    }

    broadcastToProject(result.projectId, {
      type: "TASK_DELETED",
      projectId: result.projectId,
      taskId: result.id,
      deletedBy: userId,
    });

    return NextResponse.json({
      message: "Task deleted successfully",
    });
  } catch (error) {
    console.error("Delete task error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}
