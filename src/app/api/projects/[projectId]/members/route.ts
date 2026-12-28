
import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";

import { z } from "zod";

import {
  removeUserFromProjectRoom,
  broadcastToProject,
  broadcastToUser,
} from "@/websocket/events";

// ==========================================
// VALIDATION
// ==========================================

const addMemberSchema = z.object({
  email: z
    .string()
    .trim()
    .email()
    .max(254)
    .transform((email) => email.toLowerCase()),
});

const removeMemberSchema = z.object({
  memberId: z.string().uuid("Invalid member ID"),
});

type RouteContext = {
  params: Promise<{
    projectId: string;
  }>;
};

// ==========================================
// HELPERS
// ==========================================

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

// ==========================================
// GET: LIST PROJECT MEMBERS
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

    const project = await prisma.project.findFirst({
      where: {
        id: projectId,
        members: {
          some: { userId },
        },
      },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                createdAt: true,
              },
            },
          },
          orderBy: {
            joinedAt: "asc",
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
      message: "Project members retrieved successfully",
      members: project.members,
    });
  } catch (error) {
    console.error("Get project members error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

// ==========================================
// POST: ADD MEMBER (OWNER ONLY)
// ==========================================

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

    const body = await request.json().catch(() => null);
    const validation = addMemberSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          message: "Invalid email address",
          errors: validation.error.flatten(),
        },
        { status: 400 }
      );
    }

    // Verify project ownership.
    const project = await prisma.project.findFirst({
      where: {
        id: projectId,
        ownerId: userId,
      },
    });

    if (!project) {
      return NextResponse.json(
        {
          message: "Project not found or you are not the owner",
        },
        { status: 404 }
      );
    }

    const { email } = validation.data;

    // Find the user to add.
    const userToAdd = await prisma.user.findUnique({
      where: { email },
    });

    if (!userToAdd) {
      return NextResponse.json(
        {
          message: "No registered user found with this email",
        },
        { status: 404 }
      );
    }

    // Prevent adding the project owner as a regular member.
    if (userToAdd.id === userId) {
      return NextResponse.json(
        { message: "You are already the project owner" },
        { status: 409 }
      );
    }

    // Check existing membership.
    const existingMember = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId,
          userId: userToAdd.id,
        },
      },
    });

    if (existingMember) {
      return NextResponse.json(
        { message: "User is already a project member" },
        { status: 409 }
      );
    }

    // Create membership and notification atomically.
    try {
      const [member, notification] = await prisma.$transaction([
        prisma.projectMember.create({
          data: {
            projectId,
            userId: userToAdd.id,
            role: "MEMBER",
          },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        }),

        prisma.notification.create({
          data: {
            type: "PROJECT_ADDED",
            message: `You were added to the project "${project.name}"`,
            recipientId: userToAdd.id,
            actorId: userId,
          },
        }),
      ]);

      // Send the notification immediately to the added user.
      broadcastToUser(userToAdd.id, {
        type: "NEW_NOTIFICATION",
        notification,
      });

      // Notify existing project members.
      broadcastToProject(projectId, {
        type: "MEMBER_ADDED",
        projectId,
        member,
      });

      return NextResponse.json(
        {
          message: "Member added successfully",
          member,
        },
        { status: 201 }
      );
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        return NextResponse.json(
          { message: "User is already a project member" },
          { status: 409 }
        );
      }

      throw error;
    }
  } catch (error) {
    console.error("Add project member error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

// ==========================================
// DELETE: REMOVE MEMBER (OWNER ONLY)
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

    const body = await request.json().catch(() => null);
    const validation = removeMemberSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          message: "Invalid member ID",
          errors: validation.error.flatten(),
        },
        { status: 400 }
      );
    }

    // Verify project ownership.
    const project = await prisma.project.findFirst({
      where: {
        id: projectId,
        ownerId: userId,
      },
    });

    if (!project) {
      return NextResponse.json(
        {
          message: "Project not found or you are not the owner",
        },
        { status: 404 }
      );
    }

    const { memberId } = validation.data;

    // Find the member in this specific project.
    const member = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId,
          userId: memberId,
        },
      },
    });

    if (!member) {
      return NextResponse.json(
        { message: "Member not found in this project" },
        { status: 404 }
      );
    }

    // Protect the project owner.
    if (member.role === "OWNER" || memberId === userId) {
      return NextResponse.json(
        { message: "The project owner cannot be removed" },
        { status: 403 }
      );
    }

    // Delete only the matching membership.
    const result = await prisma.projectMember.deleteMany({
      where: {
        projectId,
        userId: memberId,
        role: "MEMBER",
      },
    });

    if (result.count === 0) {
      return NextResponse.json(
        { message: "Member is no longer in this project" },
        { status: 404 }
      );
    }

    // Immediately remove the user's active project subscriptions.
    removeUserFromProjectRoom(projectId, memberId);

    // Notify the remaining project members.
    broadcastToProject(projectId, {
      type: "MEMBER_REMOVED",
      projectId,
      memberId,
    });

    return NextResponse.json({
      message: "Member removed successfully",
    });
  } catch (error) {
    console.error("Remove project member error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}
