import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const recentProjects = await prisma.projectRecentVisit.findMany({
      where: {
        userId,
        project: {
          OR: [
            { ownerId: userId },
            {
              members: {
                some: { userId },
              },
            },
          ],
        },
      },
      orderBy: {
        lastVisitedAt: "desc",
      },
      take: 5,
      select: {
        lastVisitedAt: true,
        project: {
          select: {
            id: true,
            name: true,
            description: true,
            owner: {
              select: {
                id: true,
                name: true,
              },
            },
            _count: {
              select: {
                tasks: true,
                members: true,
              },
            },
          },
        },
      },
    });

    return NextResponse.json({
      projects: recentProjects.map((visit) => ({
        ...visit.project,
        lastVisitedAt: visit.lastVisitedAt,
      })),
    });
  } catch (error) {
    console.error("Fetch recent projects error:", error);

    return NextResponse.json(
      { message: "Failed to fetch recently opened projects." },
      { status: 500 },
    );
  }
}
