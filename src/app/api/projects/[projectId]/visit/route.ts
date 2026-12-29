import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> },
) {
  try {
    const userId = await getAuthenticatedUserId(request);
    const { projectId } = await context.params;

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    // Make sure the user owns or belongs to this project.
    const project = await prisma.project.findFirst({
      where: {
        id: projectId,
        OR: [
          { ownerId: userId },
          {
            members: {
              some: { userId },
            },
          },
        ],
      },
      select: { id: true },
    });

    if (!project) {
      return NextResponse.json(
        { message: "Project not found or access denied" },
        { status: 404 },
      );
    }

    // Create the visit record or update the existing one.
    await prisma.projectRecentVisit.upsert({
      where: {
        userId_projectId: {
          userId,
          projectId,
        },
      },
      create: {
        userId,
        projectId,
        lastVisitedAt: new Date(),
      },
      update: {
        lastVisitedAt: new Date(),
      },
    });

    return NextResponse.json({
      message: "Project visit recorded successfully",
    });
  } catch (error) {
    console.error("Record project visit error:", error);

    return NextResponse.json(
      { message: "Failed to record project visit" },
      { status: 500 },
    );
  }
}
