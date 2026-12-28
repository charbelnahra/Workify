
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";

const updateCommentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Comment cannot be empty")
    .max(2000, "Comment cannot exceed 2000 characters"),
});

type RouteContext = {
  params: Promise<{
    commentId: string;
  }>;
};

// PATCH: Edit your own comment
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

    const { commentId } = await context.params;

    const validation = updateCommentSchema.safeParse(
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

    const existingComment = await prisma.comment.findFirst({
      where: {
        id: commentId,
        userId,
        task: {
          project: {
            members: {
              some: { userId },
            },
          },
        },
      },
    });

    if (!existingComment) {
      return NextResponse.json(
        { message: "Comment not found or you cannot edit it" },
        { status: 404 }
      );
    }

    const comment = await prisma.comment.update({
      where: { id: commentId },
      data: {
        content: validation.data.content,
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
    });

    return NextResponse.json({
      message: "Comment updated successfully",
      comment,
    });
  } catch (error) {
    console.error("Update comment error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

// DELETE: Delete your own comment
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

    const { commentId } = await context.params;

    const existingComment = await prisma.comment.findFirst({
      where: {
        id: commentId,
        userId,
        task: {
          project: {
            members: {
              some: { userId },
            },
          },
        },
      },
    });

    if (!existingComment) {
      return NextResponse.json(
        { message: "Comment not found or you cannot delete it" },
        { status: 404 }
      );
    }

    await prisma.comment.delete({
      where: { id: commentId },
    });

    return NextResponse.json({
      message: "Comment deleted successfully",
    });
  } catch (error) {
    console.error("Delete comment error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}
