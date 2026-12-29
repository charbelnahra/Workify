import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";

import { broadcastToProject, broadcastToUser } from "@/websocket/events";

// ==========================================
// VALIDATION
// ==========================================

const uuidSchema = z.string().uuid("Invalid ID");

const updateSubtaskSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().max(5000).nullable().optional(),
    status: z.enum(["TODO", "IN_PROGRESS", "DONE"]).optional(),
    priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
    assigneeId: z.string().uuid().nullable().optional(),
    dueDate: z.string().nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided.",
  });

// ==========================================
// PATCH: UPDATE SUBTASK
// ==========================================

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ taskId: string; subtaskId: string }> },
) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const { taskId, subtaskId } = await context.params;

    if (
      !uuidSchema.safeParse(taskId).success ||
      !uuidSchema.safeParse(subtaskId).success
    ) {
      return NextResponse.json({ error: "Invalid task ID." }, { status: 400 });
    }

    const body = await request.json();
    const validation = updateSubtaskSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          error: "Invalid subtask data.",
          details: validation.error.flatten(),
        },
        { status: 400 },
      );
    }

    const data = validation.data;

    if (data.dueDate) {
      const parsedDate = new Date(data.dueDate);

      if (Number.isNaN(parsedDate.getTime())) {
        return NextResponse.json(
          { error: "Invalid due date." },
          { status: 400 },
        );
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      const parentTask = await tx.task.findFirst({
        where: {
          id: taskId,
          parentTaskId: null,
          project: {
            members: {
              some: { userId },
            },
          },
        },
        select: {
          id: true,
          projectId: true,
        },
      });

      if (!parentTask) {
        return { error: "Parent task not found.", status: 404 as const };
      }

      const existingSubtask = await tx.task.findFirst({
        where: {
          id: subtaskId,
          parentTaskId: taskId,
          projectId: parentTask.projectId,
        },
      });

      if (!existingSubtask) {
        return { error: "Subtask not found.", status: 404 as const };
      }

      if (data.assigneeId) {
        const member = await tx.projectMember.findUnique({
          where: {
            projectId_userId: {
              projectId: parentTask.projectId,
              userId: data.assigneeId,
            },
          },
        });

        if (!member) {
          return {
            error: "The assignee is not a member of this project.",
            status: 400 as const,
          };
        }
      }

      const updateData: {
        title?: string;
        description?: string | null;
        status?: "TODO" | "IN_PROGRESS" | "DONE";
        priority?: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
        assigneeId?: string | null;
        dueDate?: Date | null;
      } = {};

      if (data.title !== undefined) updateData.title = data.title;
      if (data.description !== undefined)
        updateData.description = data.description;
      if (data.status !== undefined) updateData.status = data.status;
      if (data.priority !== undefined) updateData.priority = data.priority;
      if (data.assigneeId !== undefined)
        updateData.assigneeId = data.assigneeId;
      if (data.dueDate !== undefined) {
        updateData.dueDate = data.dueDate ? new Date(data.dueDate) : null;
      }

      const subtask = await tx.task.update({
        where: { id: subtaskId },
        data: updateData,
        include: {
          assignee: {
            select: { id: true, name: true, email: true },
          },
          creator: {
            select: { id: true, name: true },
          },
        },
      });

      const changes = Object.keys(updateData);

      const activity = await tx.taskActivity.create({
        data: {
          taskId,
          userId,
          action: "SUBTASK_UPDATED",
          details: {
            subtaskId,
            title: subtask.title,
            changes,
          },
        },
        include: {
          user: {
            select: { id: true, name: true },
          },
        },
      });

      let notification = null;

      if (
        data.assigneeId &&
        data.assigneeId !== existingSubtask.assigneeId &&
        data.assigneeId !== userId
      ) {
        notification = await tx.notification.create({
          data: {
            recipientId: data.assigneeId,
            type: "TASK_ASSIGNED",
            message: `You have been assigned to subtask "${subtask.title}".`,
            actorId: userId,
            taskId: subtask.id,
          },
          include: {
            actor: {
              select: { id: true, name: true },
            },
            task: {
              select: { id: true, title: true },
            },
          },
        });
      }

      return {
        subtask,
        activity,
        notification,
        projectId: parentTask.projectId,
      };
    });

    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status },
      );
    }

    broadcastToProject(result.projectId, {
      type: "SUBTASK_UPDATED",
      projectId: result.projectId,
      parentTaskId: taskId,
      subtask: result.subtask,
    });

    broadcastToProject(result.projectId, {
      type: "TASK_ACTIVITY_CREATED",
      projectId: result.projectId,
      taskId,
      activity: result.activity,
    });

    if (result.notification) {
      broadcastToUser(result.notification.recipientId, {
        type: "NEW_NOTIFICATION",
        notification: result.notification,
      });
    }

    return NextResponse.json({
      message: "Subtask updated successfully.",
      subtask: result.subtask,
    });
  } catch (error) {
    console.error("UPDATE SUBTASK ERROR:", error);

    return NextResponse.json(
      { error: "Failed to update subtask." },
      { status: 500 },
    );
  }
}

// ==========================================
// DELETE: DELETE SUBTASK
// ==========================================

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ taskId: string; subtaskId: string }> },
) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const { taskId, subtaskId } = await context.params;

    if (
      !uuidSchema.safeParse(taskId).success ||
      !uuidSchema.safeParse(subtaskId).success
    ) {
      return NextResponse.json({ error: "Invalid task ID." }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const parentTask = await tx.task.findFirst({
        where: {
          id: taskId,
          parentTaskId: null,
          project: {
            members: {
              some: { userId },
            },
          },
        },
        select: {
          id: true,
          projectId: true,
        },
      });

      if (!parentTask) {
        return { error: "Parent task not found.", status: 404 as const };
      }

      const subtask = await tx.task.findFirst({
        where: {
          id: subtaskId,
          parentTaskId: taskId,
          projectId: parentTask.projectId,
        },
        select: {
          id: true,
          title: true,
          position: true,
        },
      });

      if (!subtask) {
        return { error: "Subtask not found.", status: 404 as const };
      }

      await tx.task.delete({
        where: { id: subtaskId },
      });

      const remainingSubtasks = await tx.task.findMany({
        where: {
          parentTaskId: taskId,
          projectId: parentTask.projectId,
        },
        orderBy: { position: "asc" },
        select: { id: true },
      });

      await Promise.all(
        remainingSubtasks.map((item, index) =>
          tx.task.update({
            where: { id: item.id },
            data: { position: index },
          }),
        ),
      );

      const activity = await tx.taskActivity.create({
        data: {
          taskId,
          userId,
          action: "SUBTASK_DELETED",
          details: {
            subtaskId,
            title: subtask.title,
          },
        },
        include: {
          user: {
            select: { id: true, name: true },
          },
        },
      });

      return {
        projectId: parentTask.projectId,
        activity,
        deletedSubtaskId: subtaskId,
      };
    });

    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status },
      );
    }

    broadcastToProject(result.projectId, {
      type: "SUBTASK_DELETED",
      projectId: result.projectId,
      parentTaskId: taskId,
      subtaskId: result.deletedSubtaskId,
    });

    broadcastToProject(result.projectId, {
      type: "TASK_ACTIVITY_CREATED",
      projectId: result.projectId,
      taskId,
      activity: result.activity,
    });

    return NextResponse.json({
      message: "Subtask deleted successfully.",
    });
  } catch (error) {
    console.error("DELETE SUBTASK ERROR:", error);

    return NextResponse.json(
      { error: "Failed to delete subtask." },
      { status: 500 },
    );
  }
}
