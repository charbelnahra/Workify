import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";
import {
  broadcastTaskLabelsUpdated,
  broadcastToProject,
} from "@/websocket/events";

const labelSchema = z.object({
  labelId: z.string().uuid(),
});

type RouteContext = {
  params: Promise<{ taskId: string }>;
};

async function getTaskAndMembership(taskId: string, userId: string) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: {
      id: true,
      projectId: true,
    },
  });

  if (!task) {
    return { task: null, membership: null };
  }

  const membership = await prisma.projectMember.findUnique({
    where: {
      projectId_userId: {
        projectId: task.projectId,
        userId,
      },
    },
  });

  return { task, membership };
}

// GET: Get labels assigned to a task
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const { taskId } = await context.params;

    const { task, membership } = await getTaskAndMembership(taskId, userId);

    if (!task || !membership) {
      return NextResponse.json(
        { message: "Task not found or access denied." },
        { status: 404 },
      );
    }

    const assignments = await prisma.taskLabelAssignment.findMany({
      where: { taskId },
      include: {
        label: true,
      },
      orderBy: {
        label: { name: "asc" },
      },
    });

    return NextResponse.json({
      labels: assignments.map((assignment) => assignment.label),
    });
  } catch (error) {
    console.error("GET TASK LABELS ERROR:", error);

    return NextResponse.json(
      { message: "Could not retrieve task labels." },
      { status: 500 },
    );
  }
}

// POST: Assign a label and record activity
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const { taskId } = await context.params;

    const { task, membership } = await getTaskAndMembership(taskId, userId);

    if (!task || !membership) {
      return NextResponse.json(
        { message: "Task not found or access denied." },
        { status: 404 },
      );
    }

    const body = await request.json();
    const validation = labelSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          message: "Invalid label data.",
          errors: validation.error.flatten(),
        },
        { status: 400 },
      );
    }

    const { labelId } = validation.data;

    const label = await prisma.taskLabel.findFirst({
      where: {
        id: labelId,
        projectId: task.projectId,
      },
    });

    if (!label) {
      return NextResponse.json(
        { message: "Label not found in this project." },
        { status: 404 },
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const existingAssignment = await tx.taskLabelAssignment.findUnique({
        where: {
          taskId_labelId: {
            taskId,
            labelId,
          },
        },
      });

      const assignment = await tx.taskLabelAssignment.upsert({
        where: {
          taskId_labelId: {
            taskId,
            labelId,
          },
        },
        update: {},
        create: {
          taskId,
          labelId,
        },
        include: {
          label: true,
        },
      });

      let activity = null;

      // Avoid duplicate activities when the label was already assigned.
      if (!existingAssignment) {
        activity = await tx.taskActivity.create({
          data: {
            taskId,
            userId,
            action: "LABEL_ADDED",
            details: {
              labelId: label.id,
              labelName: label.name,
              labelColor: label.color,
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
      }

      return { assignment, activity };
    });

    const assignments = await prisma.taskLabelAssignment.findMany({
      where: { taskId },
      include: {
        label: true,
      },
      orderBy: {
        label: { name: "asc" },
      },
    });

    broadcastTaskLabelsUpdated(
      task.projectId,
      taskId,
      assignments.map((item) => item.label),
    );

    if (result.activity) {
      broadcastToProject(task.projectId, {
        type: "TASK_ACTIVITY_CREATED",
        projectId: task.projectId,
        taskId,
        activity: result.activity,
      });
    }

    return NextResponse.json(
      {
        message: "Label assigned successfully.",
        assignment: result.assignment,
        activity: result.activity,
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("ASSIGN TASK LABEL ERROR:", error);

    return NextResponse.json(
      { message: "Something went wrong while assigning the label." },
      { status: 500 },
    );
  }
}

// DELETE: Remove a label and record activity
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const { taskId } = await context.params;

    const { task, membership } = await getTaskAndMembership(taskId, userId);

    if (!task || !membership) {
      return NextResponse.json(
        { message: "Task not found or access denied." },
        { status: 404 },
      );
    }

    const body = await request.json();
    const validation = labelSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          message: "Invalid label data.",
          errors: validation.error.flatten(),
        },
        { status: 400 },
      );
    }

    const { labelId } = validation.data;

    const label = await prisma.taskLabel.findFirst({
      where: {
        id: labelId,
        projectId: task.projectId,
      },
    });

    if (!label) {
      return NextResponse.json(
        { message: "Label not found in this project." },
        { status: 404 },
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const deleted = await tx.taskLabelAssignment.deleteMany({
        where: {
          taskId,
          labelId,
        },
      });

      if (deleted.count === 0) {
        return { error: "LABEL_NOT_ASSIGNED" as const };
      }

      const activity = await tx.taskActivity.create({
        data: {
          taskId,
          userId,
          action: "LABEL_REMOVED",
          details: {
            labelId: label.id,
            labelName: label.name,
            labelColor: label.color,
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

      return { activity };
    });

    if ("error" in result) {
      return NextResponse.json(
        { message: "This label is not assigned to the task." },
        { status: 404 },
      );
    }

    const assignments = await prisma.taskLabelAssignment.findMany({
      where: { taskId },
      include: {
        label: true,
      },
      orderBy: {
        label: { name: "asc" },
      },
    });

    broadcastTaskLabelsUpdated(
      task.projectId,
      taskId,
      assignments.map((item) => item.label),
    );

    broadcastToProject(task.projectId, {
      type: "TASK_ACTIVITY_CREATED",
      projectId: task.projectId,
      taskId,
      activity: result.activity,
    });

    return NextResponse.json({
      message: "Label removed successfully.",
      activity: result.activity,
    });
  } catch (error) {
    console.error("REMOVE TASK LABEL ERROR:", error);

    return NextResponse.json(
      { message: "Something went wrong while removing the label." },
      { status: 500 },
    );
  }
}
