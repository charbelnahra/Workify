import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> },
) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { projectId } = await context.params;

    // Verify that the user belongs to this project.
    const membership = await prisma.projectMember.findFirst({
      where: {
        projectId,
        userId,
      },
      select: {
        id: true,
      },
    });

    if (!membership) {
      return NextResponse.json(
        { message: "Project not found or access denied." },
        { status: 404 },
      );
    }

    // Create or update the user's recent visit.
    await prisma.projectRecentVisit.upsert({
      where: {
        userId_projectId: {
          userId,
          projectId,
        },
      },
      update: {
        lastVisitedAt: new Date(),
      },
      create: {
        userId,
        projectId,
        lastVisitedAt: new Date(),
      },
    });

    return NextResponse.json(
      { message: "Project visit recorded successfully." },
      { status: 200 },
    );
  } catch (error) {
    console.error("Record project visit error:", error);

    return NextResponse.json(
      { message: "Failed to record project visit." },
      { status: 500 },
    );
  }
}
