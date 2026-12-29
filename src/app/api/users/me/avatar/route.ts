import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

const BUCKET = "profile-avatars";
const MAX_FILE_SIZE = 5 * 1024 * 1024;

const allowedTypes: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function getStoragePath(avatarUrl: string | null) {
  if (!avatarUrl) return null;

  const marker = `/storage/v1/object/public/${BUCKET}/`;
  const index = avatarUrl.indexOf(marker);

  if (index === -1) return null;

  return decodeURIComponent(
    avatarUrl.slice(index + marker.length).split("?")[0],
  );
}

function isValidImage(buffer: Buffer, mimeType: string) {
  if (mimeType === "image/jpeg") {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }

  if (mimeType === "image/png") {
    return (
      buffer.length >= 8 &&
      buffer
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    );
  }

  if (mimeType === "image/webp") {
    return (
      buffer.length >= 12 &&
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP"
    );
  }

  return false;
}

// POST: Upload or replace profile picture
export async function POST(request: NextRequest) {
  let uploadedPath: string | null = null;

  try {
    const userId = getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { message: "Please select an image" },
        { status: 400 },
      );
    }

    if (file.size === 0 || file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { message: "Image must be between 1 byte and 5 MB" },
        { status: 400 },
      );
    }

    const extension = allowedTypes[file.type];

    if (!extension) {
      return NextResponse.json(
        { message: "Only JPEG, PNG, and WebP images are allowed" },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    if (!isValidImage(buffer, file.type)) {
      return NextResponse.json(
        { message: "The uploaded file is not a valid image" },
        { status: 400 },
      );
    }

    const storagePath = `${userId}/${randomUUID()}.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(storagePath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      console.error("Avatar upload error:", uploadError);

      return NextResponse.json(
        { message: "Failed to upload profile picture" },
        { status: 500 },
      );
    }

    uploadedPath = storagePath;

    const { data } = supabase.storage.from(BUCKET).getPublicUrl(storagePath);

    const avatarUrl = data.publicUrl;

    const previousUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { avatarUrl: true },
    });

    if (!previousUser) {
      throw new Error("User not found");
    }

    const user = await prisma.user.update({
      where: { id: userId },
      data: { avatarUrl },
      select: {
        id: true,
        name: true,
        email: true,
        bio: true,
        avatarUrl: true,
        createdAt: true,
      },
    });

    uploadedPath = null;

    // Remove the previous image after the new one is saved.
    const previousPath = getStoragePath(previousUser.avatarUrl);

    if (previousPath && previousPath !== storagePath) {
      const { error: deleteError } = await supabase.storage
        .from(BUCKET)
        .remove([previousPath]);

      if (deleteError) {
        console.error("Previous avatar cleanup error:", deleteError);
      }
    }

    return NextResponse.json({
      message: "Profile picture updated successfully",
      user,
    });
  } catch (error) {
    console.error("Avatar upload error:", error);

    // Clean up the newly uploaded image if the database update fails.
    if (uploadedPath) {
      const { error: cleanupError } = await supabase.storage
        .from(BUCKET)
        .remove([uploadedPath]);

      if (cleanupError) {
        console.error("Avatar cleanup error:", cleanupError);
      }
    }

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const userId = getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        avatarUrl: true,
      },
    });

    if (!user) {
      return NextResponse.json({ message: "User not found" }, { status: 404 });
    }

    if (!user.avatarUrl) {
      return NextResponse.json(
        { message: "No profile picture to remove" },
        { status: 400 },
      );
    }

    // Remove avatar from database.
    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: null },
      select: {
        id: true,
        name: true,
        email: true,
        bio: true,
        avatarUrl: true,
        createdAt: true,
      },
    });

    // Remove avatar from Supabase Storage.
    const storagePath = getStoragePath(user.avatarUrl);

    if (storagePath) {
      const { error: deleteError } = await supabase.storage
        .from(BUCKET)
        .remove([storagePath]);

      if (deleteError) {
        console.error("Avatar deletion error:", deleteError);
      }
    }

    return NextResponse.json({
      message: "Profile picture removed successfully",
      user: updatedUser,
    });
  } catch (error) {
    console.error("Remove avatar error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}
