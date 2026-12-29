import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";
import { broadcastToProject } from "@/websocket/events";

// ==========================================
// VALIDATION
// ==========================================

const taskIdSchema = z.string().uuid();

const createChecklistItemSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Checklist item title is required.")
    .max(200, "Title cannot exceed 200 characters."),
});

// ==========================================
// GET: FETCH CHECKLIST ITEMS
// ==========================================

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ taskId: string }> },
) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const { taskId } = await context.params;

    if (!taskIdSchema.safeParse(taskId).success) {
      return NextResponse.json({ error: "Invalid task ID." }, { status: 400 });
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
      select: {
        id: true,
        checklistItems: {
          orderBy: { position: "asc" },
        },
      },
    });

    if (!task) {
      return NextResponse.json({ error: "Task not found." }, { status: 404 });
    }

    const total = task.checklistItems.length;
    const completed = task.checklistItems.filter(
      (item) => item.isCompleted,
    ).length;

    const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);

    return NextResponse.json({
      items: task.checklistItems,
      progress: {
        total,
        completed,
        percentage,
      },
    });
  } catch (error) {
    console.error("GET CHECKLIST ERROR:", error);

    return NextResponse.json(
      { error: "Failed to fetch checklist items." },
      { status: 500 },
    );
  }
}

// ==========================================
// POST: CREATE CHECKLIST ITEM
// ==========================================

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ taskId: string }> },
) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const { taskId } = await context.params;

    if (!taskIdSchema.safeParse(taskId).success) {
      return NextResponse.json({ error: "Invalid task ID." }, { status: 400 });
    }

    const body = await request.json();
    const validation = createChecklistItemSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          error: "Invalid checklist item.",
          details: validation.error.flatten(),
        },
        { status: 400 },
      );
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

      const position = await tx.taskChecklistItem.count({
        where: { taskId },
      });

      const item = await tx.taskChecklistItem.create({
        data: {
          title: validation.data.title,
          taskId,
          position,
        },
      });

      const activity = await tx.taskActivity.create({
        data: {
          taskId,
          userId,
          action: "CHECKLIST_ITEM_CREATED",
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

      return {
        item,
        activity,
        projectId: task.projectId,
      };
    });

    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status },
      );
    }

    broadcastToProject(result.projectId, {
      type: "CHECKLIST_ITEM_CREATED",
      projectId: result.projectId,
      taskId,
      item: result.item,
    });

    broadcastToProject(result.projectId, {
      type: "TASK_ACTIVITY_CREATED",
      projectId: result.projectId,
      taskId,
      activity: result.activity,
    });

    return NextResponse.json(
      {
        message: "Checklist item created successfully.",
        item: result.item,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("CREATE CHECKLIST ITEM ERROR:", error);

    return NextResponse.json(
      { error: "Failed to create checklist item." },
      { status: 500 },
    );
  }
}
