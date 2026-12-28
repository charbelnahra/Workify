import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import path from "path";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { attachmentSchema } from "@/lib/validations/attachment";
import { broadcastToProject } from "@/websocket/events";

const BUCKET = "task-attachments";

const MAX_FILE_SIZE = 10 * 1024 * 1024;

type RouteContext = {
  params: Promise<{ taskId: string }>;
};

const allowedExtensions: Record<string, string[]> = {
  "application/pdf": [".pdf"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "text/plain": [".txt"],
  "application/msword": [".doc"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [
    ".docx",
  ],
  "application/vnd.ms-excel": [".xls"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [
    ".xlsx",
  ],
};

async function getAccessibleTask(taskId: string, userId: string) {
  return prisma.task.findFirst({
    where: {
      id: taskId,
      project: {
        members: {
          some: { userId },
        },
      },
    },
    select: {
      id: true,
      title: true,
      projectId: true,
      project: {
        select: {
          ownerId: true,
        },
      },
    },
  });
}

// GET: List attachments
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { taskId } = await context.params;

    const task = await getAccessibleTask(taskId, userId);

    if (!task) {
      return NextResponse.json(
        { message: "Task not found or access denied" },
        { status: 404 },
      );
    }

    const attachments = await prisma.taskAttachment.findMany({
      where: { taskId },
      include: {
        uploadedBy: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const attachmentsWithUrls = await Promise.all(
      attachments.map(async (attachment) => {
        const { data, error } = await supabase.storage
          .from(BUCKET)
          .createSignedUrl(attachment.storagePath, 60 * 10);

        if (error) {
          console.error("Signed URL error:", error);
        }

        return {
          ...attachment,
          downloadUrl: error ? null : data.signedUrl,
          canDelete:
            attachment.uploadedById === userId ||
            task.project.ownerId === userId,
        };
      }),
    );

    return NextResponse.json({
      attachments: attachmentsWithUrls,
    });
  } catch (error) {
    console.error("Get attachments error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}

// POST: Upload attachment and record activity
export async function POST(request: NextRequest, context: RouteContext) {
  let uploadedStoragePath: string | null = null;

  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { taskId } = await context.params;

    const task = await getAccessibleTask(taskId, userId);

    if (!task) {
      return NextResponse.json(
        { message: "Task not found or access denied" },
        { status: 404 },
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { message: "Please select a file" },
        { status: 400 },
      );
    }

    const validation = attachmentSchema.safeParse({
      fileName: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
    });

    if (!validation.success) {
      return NextResponse.json(
        {
          message: "Invalid attachment",
          errors: validation.error.flatten(),
        },
        { status: 400 },
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { message: "Maximum file size is 10 MB" },
        { status: 400 },
      );
    }

    const extension = path.extname(file.name).toLowerCase();
    const allowed = allowedExtensions[file.type] ?? [];

    if (!allowed.includes(extension)) {
      return NextResponse.json(
        { message: "File extension does not match its file type" },
        { status: 400 },
      );
    }

    const safeName = path.basename(file.name).replace(/[^a-zA-Z0-9._-]/g, "_");

    const storagePath = `${task.projectId}/${taskId}/${randomUUID()}-${safeName}`;

    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(storagePath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      console.error("Storage upload error:", uploadError);

      return NextResponse.json(
        { message: "Failed to upload attachment" },
        { status: 500 },
      );
    }

    uploadedStoragePath = storagePath;

    // Create attachment and activity together.
    const result = await prisma.$transaction(async (tx) => {
      const attachment = await tx.taskAttachment.create({
        data: {
          fileName: validation.data.fileName,
          storagePath,
          mimeType: validation.data.mimeType,
          sizeBytes: validation.data.sizeBytes,
          taskId,
          uploadedById: userId,
        },
        include: {
          uploadedBy: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      });

      const activity = await tx.taskActivity.create({
        data: {
          taskId,
          userId,
          action: "ATTACHMENT_UPLOADED",
          details: {
            attachmentId: attachment.id,
            fileName: attachment.fileName,
            mimeType: attachment.mimeType,
            sizeBytes: attachment.sizeBytes,
          },
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      });

      return { attachment, activity };
    });

    const { data: signedUrlData, error: signedUrlError } =
      await supabase.storage.from(BUCKET).createSignedUrl(storagePath, 60 * 10);

    broadcastToProject(task.projectId, {
      type: "ATTACHMENT_CREATED",
      projectId: task.projectId,
      taskId,
      attachment: result.attachment,
      uploadedBy: userId,
    });

    broadcastToProject(task.projectId, {
      type: "TASK_ACTIVITY_CREATED",
      projectId: task.projectId,
      taskId,
      activity: result.activity,
    });

    return NextResponse.json(
      {
        message: "Attachment uploaded successfully",
        attachment: {
          ...result.attachment,
          downloadUrl:
            signedUrlError || !signedUrlData ? null : signedUrlData.signedUrl,
          canDelete: true,
        },
        activity: result.activity,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Upload attachment error:", error);

    // Clean up the uploaded file if database creation fails.
    if (uploadedStoragePath) {
      const { error: cleanupError } = await supabase.storage
        .from(BUCKET)
        .remove([uploadedStoragePath]);

      if (cleanupError) {
        console.error("Storage cleanup error:", cleanupError);
      }
    }

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}

// DELETE: Delete attachment and record activity
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { taskId } = await context.params;
    const attachmentId = request.nextUrl.searchParams.get("attachmentId");

    if (!attachmentId) {
      return NextResponse.json(
        { message: "Attachment ID is required" },
        { status: 400 },
      );
    }

    const task = await getAccessibleTask(taskId, userId);

    if (!task) {
      return NextResponse.json(
        { message: "Task not found or access denied" },
        { status: 404 },
      );
    }

    const attachment = await prisma.taskAttachment.findFirst({
      where: {
        id: attachmentId,
        taskId,
      },
    });

    if (!attachment) {
      return NextResponse.json(
        { message: "Attachment not found" },
        { status: 404 },
      );
    }

    const isUploader = attachment.uploadedById === userId;
    const isProjectOwner = task.project.ownerId === userId;

    if (!isUploader && !isProjectOwner) {
      return NextResponse.json(
        { message: "You are not allowed to delete this attachment" },
        { status: 403 },
      );
    }

    const { error: storageError } = await supabase.storage
      .from(BUCKET)
      .remove([attachment.storagePath]);

    if (storageError) {
      console.error("Storage deletion error:", storageError);

      return NextResponse.json(
        { message: "Failed to delete file from storage" },
        { status: 500 },
      );
    }

    // Delete attachment and create activity in one database transaction.
    const activity = await prisma.$transaction(async (tx) => {
      await tx.taskAttachment.delete({
        where: { id: attachmentId },
      });

      return tx.taskActivity.create({
        data: {
          taskId,
          userId,
          action: "ATTACHMENT_DELETED",
          details: {
            attachmentId: attachment.id,
            fileName: attachment.fileName,
            mimeType: attachment.mimeType,
            sizeBytes: attachment.sizeBytes,
          },
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      });
    });

    broadcastToProject(task.projectId, {
      type: "ATTACHMENT_DELETED",
      projectId: task.projectId,
      taskId,
      attachmentId,
      deletedBy: userId,
    });

    broadcastToProject(task.projectId, {
      type: "TASK_ACTIVITY_CREATED",
      projectId: task.projectId,
      taskId,
      activity,
    });

    return NextResponse.json({
      message: "Attachment deleted successfully",
      activity,
    });
  } catch (error) {
    console.error("Delete attachment error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}
