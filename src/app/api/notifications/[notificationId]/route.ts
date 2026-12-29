import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";

type RouteContext = {
  params: Promise<{
    notificationId: string;
  }>;
};

const notificationIdSchema = z.string().uuid();

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { notificationId } = await context.params;

    const validation = notificationIdSchema.safeParse(notificationId);

    if (!validation.success) {
      return NextResponse.json(
        { message: "Invalid notification ID" },
        { status: 400 },
      );
    }

    const result = await prisma.notification.updateMany({
      where: {
        id: notificationId,
        recipientId: userId,
      },
      data: {
        isRead: true,
      },
    });

    if (result.count === 0) {
      return NextResponse.json(
        { message: "Notification not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({
      message: "Notification marked as read",
    });
  } catch (error) {
    console.error("Mark notification as read error:", error);

    return NextResponse.json(
      { message: "Failed to update notification" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { notificationId } = await context.params;

    const validation = notificationIdSchema.safeParse(notificationId);

    if (!validation.success) {
      return NextResponse.json(
        { message: "Invalid notification ID" },
        { status: 400 },
      );
    }

    const result = await prisma.notification.deleteMany({
      where: {
        id: notificationId,
        recipientId: userId,
      },
    });

    if (result.count === 0) {
      return NextResponse.json(
        { message: "Notification not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({
      message: "Notification deleted successfully",
    });
  } catch (error) {
    console.error("Delete notification error:", error);

    return NextResponse.json(
      { message: "Failed to delete notification" },
      { status: 500 },
    );
  }
}
