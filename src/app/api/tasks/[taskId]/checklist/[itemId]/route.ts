import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";
import { broadcastToProject } from "@/websocket/events";

// ==========================================
// VALIDATION
// ==========================================

const uuidSchema = z.string().uuid();

const updateChecklistItemSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    isCompleted: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided.",
  });

// ==========================================
// PATCH: UPDATE CHECKLIST ITEM
// ==========================================

export async function PATCH(
  request: NextRequest,
  context: {
    params: Promise<{ taskId: string; itemId: string }>;
  },
) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const { taskId, itemId } = await context.params;

    if (
      !uuidSchema.safeParse(taskId).success ||
      !uuidSchema.safeParse(itemId).success
    ) {
      return NextResponse.json({ error: "Invalid ID." }, { status: 400 });
    }

    const body = await request.json();
    const validation = updateChecklistItemSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          error: "Invalid checklist item data.",
          details: validation.error.flatten(),
        },
        { status: 400 },
      );
    }

    const data = validation.data;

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
          projectId: true,
        },
      });

      if (!task) {
        return {
          error: "Task not found.",
          status: 404 as const,
        };
      }

      const existingItem = await tx.taskChecklistItem.findFirst({
        where: {
          id: itemId,
          taskId,
        },
      });

      if (!existingItem) {
        return {
          error: "Checklist item not found.",
          status: 404 as const,
        };
      }

      const item = await tx.taskChecklistItem.update({
        where: { id: itemId },
        data: {
          ...(data.title !== undefined && { title: data.title }),
          ...(data.isCompleted !== undefined && {
            isCompleted: data.isCompleted,
          }),
        },
      });

      const changes: string[] = [];

      if (data.title !== undefined) changes.push("title");

      if (data.isCompleted !== undefined) {
        changes.push("completion status");
      }

      const activity = await tx.taskActivity.create({
        data: {
          taskId,
          userId,
          action: "CHECKLIST_ITEM_UPDATED",
          details: {
            checklistItemId: item.id,
            title: item.title,
            changes,
            isCompleted: item.isCompleted,
          },
        },
        include: {
          user: {
            select: { id: true, name: true },
          },
        },
      });

      const items = await tx.taskChecklistItem.findMany({
        where: { taskId },
        select: { isCompleted: true },
      });

      const total = items.length;
      const completed = items.filter(
        (checklistItem) => checklistItem.isCompleted,
      ).length;

      return {
        item,
        activity,
        projectId: task.projectId,
        progress: {
          total,
          completed,
          percentage: total === 0 ? 0 : Math.round((completed / total) * 100),
        },
      };
    });

    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status },
      );
    }

    broadcastToProject(result.projectId, {
      type: "CHECKLIST_ITEM_UPDATED",
      projectId: result.projectId,
      taskId,
      item: result.item,
      progress: result.progress,
    });

    broadcastToProject(result.projectId, {
      type: "TASK_ACTIVITY_CREATED",
      projectId: result.projectId,
      taskId,
      activity: result.activity,
    });

    return NextResponse.json({
      message: "Checklist item updated successfully.",
      item: result.item,
      progress: result.progress,
    });
  } catch (error) {
    console.error("UPDATE CHECKLIST ITEM ERROR:", error);

    return NextResponse.json(
      { error: "Failed to update checklist item." },
      { status: 500 },
    );
  }
}

// ==========================================
// DELETE: DELETE CHECKLIST ITEM
// ==========================================

export async function DELETE(
  request: NextRequest,
  context: {
    params: Promise<{ taskId: string; itemId: string }>;
  },
) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const { taskId, itemId } = await context.params;

    if (
      !uuidSchema.safeParse(taskId).success ||
      !uuidSchema.safeParse(itemId).success
    ) {
      return NextResponse.json({ error: "Invalid ID." }, { status: 400 });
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
          projectId: true,
        },
      });

      if (!task) {
        return {
          error: "Task not found.",
          status: 404 as const,
        };
      }

      const item = await tx.taskChecklistItem.findFirst({
        where: {
          id: itemId,
          taskId,
        },
      });

      if (!item) {
        return {
          error: "Checklist item not found.",
          status: 404 as const,
        };
      }

      await tx.taskChecklistItem.delete({
        where: { id: itemId },
      });

      const remainingItems = await tx.taskChecklistItem.findMany({
        where: { taskId },
        orderBy: { position: "asc" },
        select: { id: true },
      });

      await Promise.all(
        remainingItems.map((remainingItem, index) =>
          tx.taskChecklistItem.update({
            where: { id: remainingItem.id },
            data: { position: index },
          }),
        ),
      );

      const activity = await tx.taskActivity.create({
        data: {
          taskId,
          userId,
          action: "CHECKLIST_ITEM_DELETED",
          details: {
            checklistItemId: item.id,
            title: item.title,
          },
        },
        include: {
          user: {
            select: { id: true, name: true },
          },
        },
      });

      const items = await tx.taskChecklistItem.findMany({
        where: { taskId },
        select: { isCompleted: true },
      });

      const total = items.length;
      const completed = items.filter(
        (checklistItem) => checklistItem.isCompleted,
      ).length;

      return {
        projectId: task.projectId,
        activity,
        deletedItemId: itemId,
        progress: {
          total,
          completed,
          percentage: total === 0 ? 0 : Math.round((completed / total) * 100),
        },
      };
    });

    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status },
      );
    }

    broadcastToProject(result.projectId, {
      type: "CHECKLIST_ITEM_DELETED",
      projectId: result.projectId,
      taskId,
      itemId: result.deletedItemId,
      progress: result.progress,
    });

    broadcastToProject(result.projectId, {
      type: "TASK_ACTIVITY_CREATED",
      projectId: result.projectId,
      taskId,
      activity: result.activity,
    });

    return NextResponse.json({
      message: "Checklist item deleted successfully.",
      progress: result.progress,
    });
  } catch (error) {
    console.error("DELETE CHECKLIST ITEM ERROR:", error);

    return NextResponse.json(
      { error: "Failed to delete checklist item." },
      { status: 500 },
    );
  }
}
