
import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";

import { z } from "zod";

import {
  broadcastToProject,
  removeProjectRoom,
} from "@/websocket/events";

// ==========================================
// VALIDATION
// ==========================================

const projectIdSchema = z.string().uuid("Invalid project ID");

const updateProjectSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2)
      .max(100)
      .optional(),

    description: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one field must be provided"
  );

type RouteContext = {
  params: Promise<{
    projectId: string;
  }>;
};

// ==========================================
// GET: RETRIEVE PROJECT DETAILS
// ==========================================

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

    if (!projectIdSchema.safeParse(projectId).success) {
      return NextResponse.json(
        { message: "Invalid project ID" },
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
      include: {
        owner: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
        _count: {
          select: {
            tasks: true,
          },
        },
      },
    });

    if (!project) {
      return NextResponse.json(
        { message: "Project not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: "Project retrieved successfully",
      project,
    });
  } catch (error) {
    console.error("Get project error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

// ==========================================
// PATCH: UPDATE PROJECT (OWNER ONLY)
// ==========================================

export async function PATCH(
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

    if (!projectIdSchema.safeParse(projectId).success) {
      return NextResponse.json(
        { message: "Invalid project ID" },
        { status: 400 }
      );
    }

    const body = await request.json().catch(() => null);
    const validation = updateProjectSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          message: "Please provide valid project information",
          errors: validation.error.flatten(),
        },
        { status: 400 }
      );
    }

    // Update only if the authenticated user owns the project.
    const result = await prisma.project.updateMany({
      where: {
        id: projectId,
        ownerId: userId,
      },
      data: validation.data,
    });

    if (result.count === 0) {
      return NextResponse.json(
        {
          message: "Project not found or you are not the owner",
        },
        { status: 404 }
      );
    }

    const project = await prisma.project.findUnique({
      where: { id: projectId },
    });

    if (!project) {
      return NextResponse.json(
        { message: "Project not found" },
        { status: 404 }
      );
    }

    // Notify connected project members.
    broadcastToProject(projectId, {
      type: "PROJECT_UPDATED",
      project,
    });

    return NextResponse.json({
      message: "Project updated successfully",
      project,
    });
  } catch (error) {
    console.error("Update project error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

// ==========================================
// DELETE: DELETE PROJECT (OWNER ONLY)
// ==========================================

export async function DELETE(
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

    if (!projectIdSchema.safeParse(projectId).success) {
      return NextResponse.json(
        { message: "Invalid project ID" },
        { status: 400 }
      );
    }

    // Delete only if the authenticated user owns the project.
    const result = await prisma.project.deleteMany({
      where: {
        id: projectId,
        ownerId: userId,
      },
    });

    if (result.count === 0) {
      return NextResponse.json(
        {
          message: "Project not found or you are not the owner",
        },
        { status: 404 }
      );
    }

    // Notify connected members before clearing the room.
    broadcastToProject(projectId, {
      type: "PROJECT_DELETED",
      projectId,
    });

    // Remove all remaining subscriptions to this project.
    removeProjectRoom(projectId);

    return NextResponse.json({
      message: "Project deleted successfully",
    });
  } catch (error) {
    console.error("Delete project error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}
