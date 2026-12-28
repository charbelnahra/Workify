
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";
import {
  broadcastLabelUpdated,
  broadcastLabelDeleted,
} from "@/websocket/events";

const updateLabelSchema = z.object({
  name: z.string().trim().min(1).max(30).optional(),
  color: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Invalid color format")
    .optional(),
}).refine(
  (data) => data.name !== undefined || data.color !== undefined,
  { message: "At least one field must be provided." }
);

type RouteContext = {
  params: Promise<{
    projectId: string;
    labelId: string;
  }>;
};

async function getMembership(projectId: string, userId: string) {
  return prisma.projectMember.findUnique({
    where: {
      projectId_userId: {
        projectId,
        userId,
      },
    },
  });
}

export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json(
        { message: "Unauthorized." },
        { status: 401 }
      );
    }

    const { projectId, labelId } = await context.params;

    const membership = await getMembership(projectId, userId);

    if (!membership) {
      return NextResponse.json(
        { message: "Project not found or access denied." },
        { status: 404 }
      );
    }

    const body = await request.json();
    const validation = updateLabelSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          message: "Invalid label data.",
          errors: validation.error.flatten(),
        },
        { status: 400 }
      );
    }

    const existingLabel = await prisma.taskLabel.findFirst({
      where: {
        id: labelId,
        projectId,
      },
    });

    if (!existingLabel) {
      return NextResponse.json(
        { message: "Label not found." },
        { status: 404 }
      );
    }

    const { name, color } = validation.data;

    if (name && name !== existingLabel.name) {
      const duplicate = await prisma.taskLabel.findUnique({
        where: {
          projectId_name: {
            projectId,
            name,
          },
        },
      });

      if (duplicate) {
        return NextResponse.json(
          { message: "A label with this name already exists." },
          { status: 409 }
        );
      }
    }

    const label = await prisma.taskLabel.update({
      where: { id: labelId },
      data: {
        ...(name !== undefined && { name }),
        ...(color !== undefined && { color }),
      },
    });
    broadcastLabelUpdated(projectId, label);

    return NextResponse.json({
      message: "Label updated successfully.",
      label,
    });
  } catch (error) {
    console.error("UPDATE LABEL ERROR:", error);

    return NextResponse.json(
      { message: "Something went wrong while updating the label." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json(
        { message: "Unauthorized." },
        { status: 401 }
      );
    }

    const { projectId, labelId } = await context.params;

    const membership = await getMembership(projectId, userId);

    if (!membership) {
      return NextResponse.json(
        { message: "Project not found or access denied." },
        { status: 404 }
      );
    }

    const label = await prisma.taskLabel.findFirst({
      where: {
        id: labelId,
        projectId,
      },
    });

    if (!label) {
      return NextResponse.json(
        { message: "Label not found." },
        { status: 404 }
      );
    }

    await prisma.taskLabel.delete({
      where: { id: labelId },
    });
    
    broadcastLabelDeleted(projectId, labelId);

    return NextResponse.json({
      message: "Label deleted successfully.",
    });
  } catch (error) {
    console.error("DELETE LABEL ERROR:", error);

    return NextResponse.json(
      { message: "Something went wrong while deleting the label." },
      { status: 500 }
    );
  }
}
