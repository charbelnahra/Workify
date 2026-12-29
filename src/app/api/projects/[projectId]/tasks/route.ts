import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";
import { createTaskSchema } from "@/lib/validations/tasks";
import { broadcastToProject, broadcastToUser } from "@/websocket/events";

type RouteContext = {
  params: Promise<{
    projectId: string;
  }>;
};

// GET: Retrieve all tasks in a project
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { projectId } = await context.params;

    const project = await prisma.project.findFirst({
      where: {
        id: projectId,
        members: {
          some: { userId },
        },
      },
    });

    if (!project) {
      return NextResponse.json(
        { message: "Project not found or access denied" },
        { status: 404 },
      );
    }

    const tasks = await prisma.task.findMany({
      where: { projectId },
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
        _count: {
          select: {
            comments: true,
          },
        },
      },
      orderBy: [{ position: "asc" }, { createdAt: "desc" }],
    });

    return NextResponse.json({
      message: "Tasks retrieved successfully",
      tasks,
    });
  } catch (error) {
    console.error("Get tasks error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}

// POST: Create a task
// POST: Create a task with its initial position and activity
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { projectId } = await context.params;

    const validation = createTaskSchema.safeParse(
      await request.json().catch(() => null),
    );

    if (!validation.success) {
      return NextResponse.json(
        {
          message: "Validation failed",
          errors: validation.error.flatten(),
        },
        { status: 400 },
      );
    }

    const { title, description, assigneeId, priority, dueDate } =
      validation.data;

    const result = await prisma.$transaction(async (tx) => {
      const project = await tx.project.findFirst({
        where: {
          id: projectId,
          members: {
            some: { userId },
          },
        },
        select: { id: true },
      });

      if (!project) {
        return { error: "PROJECT_NOT_FOUND" as const };
      }

      // Verify that the assignee belongs to this project.
      if (assigneeId) {
        const assignee = await tx.projectMember.findUnique({
          where: {
            projectId_userId: {
              projectId,
              userId: assigneeId,
            },
          },
        });

        if (!assignee) {
          return { error: "INVALID_ASSIGNEE" as const };
        }
      }

      // Find the last position in the TODO column.
      const lastTask = await tx.task.aggregate({
        where: {
          projectId,
          status: "TODO",
        },
        _max: {
          position: true,
        },
      });

      const position = (lastTask._max.position ?? -1) + 1;

      // Create the task.
      const task = await tx.task.create({
        data: {
          title,
          description,
          projectId,
          createdById: userId,
          assigneeId: assigneeId ?? null,
          priority,
          dueDate: dueDate ? new Date(dueDate) : null,
          position,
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
              email: true,
            },
          },
        },
      });

      // Record task creation in activity history.
      const activity = await tx.taskActivity.create({
        data: {
          taskId: task.id,
          userId,
          action: "TASK_CREATED",
          details: {
            title: task.title,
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

      // Create assignment notification when needed.
      let notification = null;

      if (assigneeId && assigneeId !== userId) {
        notification = await tx.notification.create({
          data: {
            type: "TASK_ASSIGNED",
            message: `You were assigned the task "${task.title}"`,
            recipientId: assigneeId,
            actorId: userId,
            taskId: task.id,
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

      return { task, activity, notification };
    });

    if ("error" in result) {
      if (result.error === "INVALID_ASSIGNEE") {
        return NextResponse.json(
          { message: "Assignee must be a member of this project" },
          { status: 400 },
        );
      }

      return NextResponse.json(
        { message: "Project not found or access denied" },
        { status: 404 },
      );
    }

    // Broadcast task creation.
    broadcastToProject(projectId, {
      type: "TASK_CREATED",
      projectId,
      task: result.task,
    });

    // Broadcast activity.
    broadcastToProject(projectId, {
      type: "TASK_ACTIVITY_CREATED",
      projectId,
      taskId: result.task.id,
      activity: result.activity,
    });

    // Broadcast assignment notification.
    if (result.notification && assigneeId) {
      broadcastToUser(assigneeId, {
        type: "NEW_NOTIFICATION",
        notification: result.notification,
      });
    }

    return NextResponse.json(
      {
        message: "Task created successfully",
        task: result.task,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Create task error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}
