import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";
import { createProjectSchema } from "@/lib/validations/project";
import { broadcastToUser } from "@/websocket/events";

// GET: Retrieve all projects belonging to the logged-in user
export async function GET(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json(
        { message: "Unauthorized. Please log in." },
        { status: 401 },
      );
    }

    const projects = await prisma.project.findMany({
      where: {
        members: {
          some: {
            userId,
          },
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
              },
            },
          },
        },
        _count: {
          select: {
            tasks: true,
          },
        },
        tasks: {
          select: {
            status: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    const projectsWithProgress = projects.map((project) => {
      const { tasks, ...projectData } = project;

      return {
        ...projectData,
        completedTasks: tasks.filter((task) => task.status === "DONE").length,
        taskStatusCounts: {
          todo: tasks.filter((task) => task.status === "TODO").length,
          inProgress: tasks.filter((task) => task.status === "IN_PROGRESS")
            .length,
          done: tasks.filter((task) => task.status === "DONE").length,
        },
      };
    });

    return NextResponse.json({
      message: "Projects retrieved successfully",
      projects: projectsWithProgress,
    });
  } catch (error) {
    console.error("Get projects error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}

// POST: Create a new project
export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json(
        { message: "Unauthorized. Please log in." },
        { status: 401 },
      );
    }

    const body = await request.json().catch(() => null);
    const validation = createProjectSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          message: "Validation failed",
          errors: validation.error.flatten(),
        },
        { status: 400 },
      );
    }

    const { name, description } = validation.data;

    const project = await prisma.project.create({
      data: {
        name,
        description,
        ownerId: userId,
        members: {
          create: {
            userId,
            role: "OWNER",
          },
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

    broadcastToUser(userId, {
      type: "PROJECT_CREATED",
      projectId: project.id,
      project,
    });

    return NextResponse.json(
      {
        message: "Project created successfully",
        project,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Create project error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}
