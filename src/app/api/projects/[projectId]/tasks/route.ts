
import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";
import { createTaskSchema } from "@/lib/validations/tasks";
import {
  broadcastToProject,
  broadcastToUser,
} from "@/websocket/events";

type RouteContext = {
  params: Promise<{
    projectId: string;
  }>;
};

// GET: Retrieve all tasks in a project
export async function GET(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const userId = getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json(
        { message: "Unauthorized" },
        { status: 401 }
      );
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
        { status: 404 }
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
      orderBy: [
        { position: "asc" },
        { createdAt: "desc" },
      ],
    });

    return NextResponse.json({
      message: "Tasks retrieved successfully",
      tasks,
    });
  } catch (error) {
    console.error("Get tasks error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

// POST: Create a task
export async function POST(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const userId = getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json(
        { message: "Unauthorized" },
        { status: 401 }
      );
    }

    const { projectId } = await context.params;

    const validation = createTaskSchema.safeParse(
      await request.json().catch(() => null)
    );

    if (!validation.success) {
      return NextResponse.json(
        {
          message: "Validation failed",
          errors: validation.error.flatten(),
        },
        { status: 400 }
      );
    }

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
        { status: 404 }
      );
    }

    const {
      title,
      description,
      assigneeId,
      priority,
      dueDate,
    } = validation.data;

    // Verify that the assignee belongs to this project
    if (assigneeId) {
      const assignee = await prisma.projectMember.findUnique({
        where: {
          projectId_userId: {
            projectId,
            userId: assigneeId,
          },
        },
      });

      if (!assignee) {
        return NextResponse.json(
          {
            message: "Assignee must be a member of this project",
          },
          { status: 400 }
        );
      }
    }

    // Create task
    const task = await prisma.task.create({
      data: {
        title,
        description,
        projectId,
        createdById: userId,
        assigneeId: assigneeId ?? null,
        priority,
        dueDate: dueDate ? new Date(dueDate) : null,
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

    // Broadcast task creation to project members
    broadcastToProject(projectId, {
      type: "TASK_CREATED",
      projectId,
      task,
    });

    // Create assignment notification
    // Create and broadcast assignment notification
if (assigneeId && assigneeId !== userId) {
  const notification = await prisma.notification.create({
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

  broadcastToUser(assigneeId, {
    type: "NEW_NOTIFICATION",
    notification,
  });
}

    return NextResponse.json(
      {
        message: "Task created successfully",
        task,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create task error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}
