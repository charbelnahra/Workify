import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";
import { broadcastToProject } from "@/websocket/events";

const dependencySchema = z.object({
  dependsOnTaskId: z.string().uuid(),
});

type RouteContext = {
  params: Promise<{ taskId: string }>;
};

async function getAccessibleTask(taskId: string, userId: string) {
  return prisma.task.findFirst({
    where: {
      id: taskId,
      project: {
        OR: [{ ownerId: userId }, { members: { some: { userId } } }],
      },
    },
    select: {
      id: true,
      title: true,
      projectId: true,
    },
  });
}

// GET: Retrieve dependencies and dependent tasks.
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

    const [dependencies, dependents] = await Promise.all([
      prisma.taskDependency.findMany({
        where: { taskId },
        include: {
          dependsOn: {
            select: {
              id: true,
              title: true,
              status: true,
              priority: true,
              dueDate: true,
              assignee: {
                select: { id: true, name: true, email: true },
              },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.taskDependency.findMany({
        where: { dependsOnTaskId: taskId },
        include: {
          task: {
            select: {
              id: true,
              title: true,
              status: true,
              priority: true,
              dueDate: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    const availableTasks = await prisma.task.findMany({
      where: {
        projectId: task.projectId,
        id: { not: taskId },
      },
      select: {
        id: true,
        title: true,
        status: true,
        priority: true,
        dueDate: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      dependencies,
      dependents,
      availableTasks,
      isBlocked: dependencies.some(
        (dependency) => dependency.dependsOn.status !== "DONE",
      ),
    });
  } catch (error) {
    console.error("Get task dependencies error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}

// POST: Add a prerequisite to a task.
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { taskId } = await context.params;

    const body = await request.json().catch(() => null);
    const validation = dependencySchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          message: "Invalid dependency data",
          errors: validation.error.flatten(),
        },
        { status: 400 },
      );
    }

    const { dependsOnTaskId } = validation.data;

    if (taskId === dependsOnTaskId) {
      return NextResponse.json(
        { message: "A task cannot depend on itself" },
        { status: 400 },
      );
    }

    const task = await getAccessibleTask(taskId, userId);

    if (!task) {
      return NextResponse.json(
        { message: "Task not found or access denied" },
        { status: 404 },
      );
    }

    const prerequisite = await prisma.task.findFirst({
      where: {
        id: dependsOnTaskId,
        projectId: task.projectId,
      },
      select: { id: true, title: true },
    });

    if (!prerequisite) {
      return NextResponse.json(
        { message: "Prerequisite task must belong to the same project" },
        { status: 400 },
      );
    }

    const existing = await prisma.taskDependency.findUnique({
      where: {
        taskId_dependsOnTaskId: {
          taskId,
          dependsOnTaskId,
        },
      },
    });

    if (existing) {
      return NextResponse.json(
        { message: "This dependency already exists" },
        { status: 409 },
      );
    }

    // Check whether adding this edge would create a cycle.
    const edges = await prisma.taskDependency.findMany({
      where: {
        task: { projectId: task.projectId },
      },
      select: {
        taskId: true,
        dependsOnTaskId: true,
      },
    });

    const graph = new Map<string, string[]>();

    for (const edge of edges) {
      const current = graph.get(edge.taskId) ?? [];
      current.push(edge.dependsOnTaskId);
      graph.set(edge.taskId, current);
    }

    // A cycle would exist if the prerequisite already depends
    // directly or indirectly on the task being updated.
    const visited = new Set<string>();
    const stack = [dependsOnTaskId];

    while (stack.length > 0) {
      const current = stack.pop()!;

      if (current === taskId) {
        return NextResponse.json(
          { message: "This dependency would create a circular dependency" },
          { status: 400 },
        );
      }

      if (visited.has(current)) continue;
      visited.add(current);

      stack.push(...(graph.get(current) ?? []));
    }

    const result = await prisma.$transaction(async (tx) => {
      const dependency = await tx.taskDependency.create({
        data: {
          taskId,
          dependsOnTaskId,
        },
        include: {
          dependsOn: {
            select: {
              id: true,
              title: true,
              status: true,
              priority: true,
              dueDate: true,
            },
          },
        },
      });

      const activity = await tx.taskActivity.create({
        data: {
          taskId,
          userId,
          action: "TASK_DEPENDENCY_ADDED",
          details: {
            dependsOnTaskId,
            dependsOnTitle: prerequisite.title,
          },
        },
        include: {
          user: {
            select: { id: true, name: true },
          },
        },
      });

      return { dependency, activity };
    });

    broadcastToProject(task.projectId, {
      type: "TASK_DEPENDENCY_ADDED",
      projectId: task.projectId,
      taskId,
      dependsOnTaskId,
      dependency: result.dependency,
      activity: result.activity,
    });

    return NextResponse.json(
      {
        message: "Task dependency added successfully",
        dependency: result.dependency,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Create task dependency error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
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

    const body = await request.json().catch(() => null);

    const validation = dependencySchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { message: "Invalid dependency data" },
        { status: 400 },
      );
    }

    const { dependsOnTaskId } = validation.data;

    const dependency = await prisma.taskDependency.findUnique({
      where: {
        taskId_dependsOnTaskId: {
          taskId,
          dependsOnTaskId,
        },
      },
      include: {
        dependsOn: {
          select: {
            id: true,
            title: true,
          },
        },
      },
    });

    if (!dependency) {
      return NextResponse.json(
        { message: "Dependency not found" },
        { status: 404 },
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.taskDependency.delete({
        where: {
          taskId_dependsOnTaskId: {
            taskId,
            dependsOnTaskId,
          },
        },
      });

      const activity = await tx.taskActivity.create({
        data: {
          taskId,
          userId,
          action: "TASK_DEPENDENCY_REMOVED",
          details: {
            dependsOnTaskId,
            dependsOnTitle: dependency.dependsOn.title,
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

      return activity;
    });

    broadcastToProject(task.projectId, {
      type: "TASK_DEPENDENCY_REMOVED",
      projectId: task.projectId,
      taskId,
      dependsOnTaskId,
      activity: result,
    });

    return NextResponse.json({
      message: "Task dependency removed successfully",
    });
  } catch (error) {
    console.error("Delete task dependency error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}
