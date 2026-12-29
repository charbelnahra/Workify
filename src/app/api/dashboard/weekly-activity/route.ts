import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json(
        { message: "Unauthorized. Please log in." },
        { status: 401 },
      );
    }

    // Use UTC consistently for date boundaries and grouping.
    const now = new Date();
    const endDate = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
        23,
        59,
        59,
        999,
      ),
    );

    const startDate = new Date(endDate);
    startDate.setUTCDate(startDate.getUTCDate() - 6);
    startDate.setUTCHours(0, 0, 0, 0);

    const activities = await prisma.taskActivity.findMany({
      where: {
        task: {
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
      },
      select: {
        details: true,
        createdAt: true,
      },
      orderBy: {
        createdAt: "asc",
      },
    });

    const days = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(startDate);
      date.setUTCDate(date.getUTCDate() + index);

      return {
        date: date.toISOString().slice(0, 10),
        completed: 0,
      };
    });

    for (const activity of activities) {
      const details = activity.details as {
        from?: string;
        to?: string;
      } | null;

      if (details?.to !== "DONE") continue;

      const dateKey = activity.createdAt.toISOString().slice(0, 10);

      const day = days.find((item) => item.date === dateKey);

      if (day) {
        day.completed += 1;
      }
    }

    return NextResponse.json({
      days,
      totalCompleted: days.reduce((total, day) => total + day.completed, 0),
    });
  } catch (error) {
    console.error("Weekly activity error:", error);

    return NextResponse.json(
      { message: "Failed to retrieve weekly activity." },
      { status: 500 },
    );
  }
}
