
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";

const updateNotificationSchema = z.object({
  notificationId: z.string().uuid().optional(),
  markAllAsRead: z.boolean().optional(),
}).refine(
  (data) =>
    data.notificationId !== undefined ||
    data.markAllAsRead === true,
  {
    message: "Provide a notification ID or set markAllAsRead to true",
  }
);

// GET: Retrieve notifications
export async function GET(request: NextRequest) {
  try {
    const userId = getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json(
        { message: "Unauthorized" },
        { status: 401 }
      );
    }

    const pageParam = Number(
      request.nextUrl.searchParams.get("page") ?? "1"
    );

    const limitParam = Number(
      request.nextUrl.searchParams.get("limit") ?? "20"
    );

    if (
      !Number.isInteger(pageParam) ||
      pageParam < 1 ||
      !Number.isInteger(limitParam) ||
      limitParam < 1 ||
      limitParam > 100
    ) {
      return NextResponse.json(
        { message: "Invalid pagination parameters" },
        { status: 400 }
      );
    }

    const [notifications, unreadCount, totalCount] =
      await prisma.$transaction([
        prisma.notification.findMany({
          where: {
            recipientId: userId,
          },
          include: {
            actor: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
            task: {
              select: {
                id: true,
                title: true,
              },
            },
          },
          orderBy: {
            createdAt: "desc",
          },
          skip: (pageParam - 1) * limitParam,
          take: limitParam,
        }),

        prisma.notification.count({
          where: {
            recipientId: userId,
            isRead: false,
          },
        }),

        prisma.notification.count({
          where: {
            recipientId: userId,
          },
        }),
      ]);

    return NextResponse.json({
      message: "Notifications retrieved successfully",
      notifications,
      unreadCount,
      pagination: {
        page: pageParam,
        limit: limitParam,
        total: totalCount,
        totalPages: Math.ceil(totalCount / limitParam),
      },
    });
  } catch (error) {
    console.error("Get notifications error:", error);

    return NextResponse.json(
      { message: "Failed to retrieve notifications" },
      { status: 500 }
    );
  }
}

// PATCH: Mark notifications as read
export async function PATCH(request: NextRequest) {
  try {
    const userId = getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json(
        { message: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => null);
    const validation = updateNotificationSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          message: "Validation failed",
          errors: validation.error.flatten(),
        },
        { status: 400 }
      );
    }

    const data = validation.data;

    if (data.markAllAsRead === true) {
      const result = await prisma.notification.updateMany({
        where: {
          recipientId: userId,
          isRead: false,
        },
        data: {
          isRead: true,
        },
      });

      return NextResponse.json({
        message: "All notifications marked as read",
        updatedCount: result.count,
      });
    }

    const result = await prisma.notification.updateMany({
      where: {
        id: data.notificationId,
        recipientId: userId,
      },
      data: {
        isRead: true,
      },
    });

    if (result.count === 0) {
      return NextResponse.json(
        { message: "Notification not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: "Notification marked as read",
    });
  } catch (error) {
    console.error("Update notification error:", error);

    return NextResponse.json(
      { message: "Failed to update notification" },
      { status: 500 }
    );
  }
}
