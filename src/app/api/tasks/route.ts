import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";
import { broadcastToProject, broadcastToUser } from "@/websocket/events";

const createTaskSchema = z.object({
  projectId: z.string().uuid(),
  title: z.string().trim().min(2).max(150),
  description: z.string().trim().max(2000).nullable().optional(),
  status: z.enum(["TODO", "IN_PROGRESS", "DONE"]).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
  assigneeId: z.string().uuid().nullable().optional(),
  dueDate: z.string().datetime().nullable().optional(),
  startDate: z.string().datetime().nullable().optional(),
});

// GET: List tasks for a project or all calendar tasks.
export async function GET(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const projectId = request.nextUrl.searchParams.get("projectId");

    // Fetch tasks for one specific project.
    if (projectId) {
      if (!z.string().uuid().safeParse(projectId).success) {
        return NextResponse.json(
          { message: "A valid project ID is required" },
          { status: 400 },
        );
      }

      const membership = await prisma.projectMember.findUnique({
        where: {
          projectId_userId: {
            projectId,
            userId,
          },
        },
      });

      if (!membership) {
        return NextResponse.json(
          { message: "Project not found or access denied" },
          { status: 404 },
        );
      }

      const tasks = await prisma.task.findMany({
        where: {
          projectId,
        },
        include: {
          assignee: true,
          creator: true,
          labels: {
            include: {
              label: true,
            },
          },
          _count: {
            select: {
              comments: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
      });

      return NextResponse.json({
        tasks: tasks.map((task) => ({
          ...task,
          labels: task.labels.map((assignment) => assignment.label),
        })),
      });
    }

    // Global calendar: find every project the user belongs to.
    const memberships = await prisma.projectMember.findMany({
      where: {
        userId,
      },
      select: {
        projectId: true,
      },
    });

    const projectIds = memberships.map((membership) => membership.projectId);

    if (projectIds.length === 0) {
      return NextResponse.json({ tasks: [] });
    }

    // Only return tasks with due dates for the calendar.
    const tasks = await prisma.task.findMany({
      where: {
        projectId: {
          in: projectIds,
        },
        OR: [{ startDate: { not: null } }, { dueDate: { not: null } }],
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
        project: {
          select: {
            id: true,
            name: true,
          },
        },
        labels: {
          include: {
            label: true,
          },
        },
        _count: {
          select: {
            comments: true,
          },
        },
      },
      orderBy: [{ startDate: "asc" }, { dueDate: "asc" }],
    });

    return NextResponse.json({
      tasks: tasks.map((task) => ({
        ...task,
        labels: task.labels.map((assignment) => assignment.label),
      })),
    });
  } catch (error) {
    console.error("Get tasks error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}

// POST: Create task and record activity.
export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const validation = createTaskSchema.safeParse(body);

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
      const membership = await tx.projectMember.findUnique({
        where: {
          projectId_userId: {
            projectId: data.projectId,
            userId,
          },
        },
      });

      if (!membership) {
        return { error: "PROJECT_ACCESS_DENIED" as const };
      }

      // The assignee must also belong to this project.
      if (data.assigneeId) {
        const assigneeMembership = await tx.projectMember.findUnique({
          where: {
            projectId_userId: {
              projectId: data.projectId,
              userId: data.assigneeId,
            },
          },
        });

        if (!assigneeMembership) {
          return { error: "INVALID_ASSIGNEE" as const };
        }
      }

      const task = await tx.task.create({
        data: {
          title: data.title,
          description: data.description,
          status: data.status ?? "TODO",
          priority: data.priority ?? "MEDIUM",
          dueDate: data.dueDate == null ? null : new Date(data.dueDate),
          startDate: data.startDate ? new Date(data.startDate) : null,

          project: {
            connect: {
              id: data.projectId,
            },
          },

          creator: {
            connect: {
              id: userId,
            },
          },

          ...(data.assigneeId
            ? {
                assignee: {
                  connect: {
                    id: data.assigneeId,
                  },
                },
              }
            : {}),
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
          _count: {
            select: {
              comments: true,
            },
          },
        },
      });

      // Automatically record task creation.
      const activity = await tx.taskActivity.create({
        data: {
          taskId: task.id,
          userId,
          action: "TASK_CREATED",
          details: {
            title: task.title,
            description: task.description,
            status: task.status,
            priority: task.priority,
            assigneeId: task.assigneeId,
            dueDate: task.dueDate?.toISOString() ?? null,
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
            message: `You were assigned the task "${task.title}"`,
            recipientId: data.assigneeId,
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

      return {
        task,
        activity,
        notification,
      };
    });

    if ("error" in result) {
      if (result.error === "PROJECT_ACCESS_DENIED") {
        return NextResponse.json(
          { message: "Project not found or access denied" },
          { status: 404 },
        );
      }

      return NextResponse.json(
        { message: "Assignee must be a project member" },
        { status: 400 },
      );
    }

    broadcastToProject(data.projectId, {
      type: "TASK_CREATED",
      projectId: data.projectId,
      task: result.task,
      createdBy: userId,
    });

    broadcastToProject(data.projectId, {
      type: "TASK_ACTIVITY_CREATED",
      projectId: data.projectId,
      taskId: result.task.id,
      activity: result.activity,
    });

    if (result.notification && data.assigneeId) {
      broadcastToUser(data.assigneeId, {
        type: "NEW_NOTIFICATION",
        notification: result.notification,
      });
    }

    return NextResponse.json(
      {
        message: "Task created successfully",
        task: result.task,
        activity: result.activity,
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
