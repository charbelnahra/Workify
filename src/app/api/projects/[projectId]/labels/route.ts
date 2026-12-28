
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";
import { broadcastLabelCreated } from "@/websocket/events";

const createLabelSchema = z.object({
  name: z.string().trim().min(1).max(30),
  color: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Invalid color format")
    .optional(),
});

type RouteContext = {
  params: Promise<{ projectId: string }>;
};

export async function GET(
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

    const { projectId } = await context.params;

    const membership = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId,
          userId,
        },
      },
    });

    if (!membership) {
      return NextResponse.json(
        { message: "Project not found or access denied." },
        { status: 404 }
      );
    }

    const labels = await prisma.taskLabel.findMany({
      where: { projectId },
      include: {
        _count: {
          select: { tasks: true },
        },
      },
      orderBy: { name: "asc" },
    });

    return NextResponse.json({
      message: "Labels retrieved successfully.",
      labels,
    });
  } catch (error) {
    console.error("GET PROJECT LABELS ERROR:", error);

    return NextResponse.json(
      { message: "Something went wrong while retrieving labels." },
      { status: 500 }
    );
  }
}

export async function POST(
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

    const { projectId } = await context.params;
    const body = await request.json();

    const validation = createLabelSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          message: "Invalid label data.",
          errors: validation.error.flatten(),
        },
        { status: 400 }
      );
    }

    const membership = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId,
          userId,
        },
      },
    });

    if (!membership) {
      return NextResponse.json(
        { message: "Project not found or access denied." },
        { status: 404 }
      );
    }

    const { name, color } = validation.data;

    const existingLabel = await prisma.taskLabel.findUnique({
      where: {
        projectId_name: {
          projectId,
          name,
        },
      },
    });

    if (existingLabel) {
      return NextResponse.json(
        { message: "A label with this name already exists." },
        { status: 409 }
      );
    }

    const label = await prisma.taskLabel.create({
      data: {
        name,
        color: color ?? "#6366F1",
        projectId,
      },
    });
    broadcastLabelCreated(projectId, label);

    return NextResponse.json(
      {
        message: "Label created successfully.",
        label,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("CREATE PROJECT LABEL ERROR:", error);

    return NextResponse.json(
      { message: "Something went wrong while creating the label." },
      { status: 500 }
    );
  }
}
