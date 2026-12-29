import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/auth";
import { comparePassword, hashPassword } from "@/lib/password";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required."),
  newPassword: z
    .string()
    .min(8, "New password must contain at least 8 characters.")
    .max(72, "New password must not exceed 72 characters."),
});

export async function PATCH(request: NextRequest) {
  try {
    // Verify authentication
    const userId = getAuthenticatedUserId(request);

    if (!userId) {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    // Validate request body
    const body = await request.json();
    const validation = changePasswordSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          message: validation.error.issues[0]?.message || "Invalid input.",
        },
        { status: 400 },
      );
    }

    const { currentPassword, newPassword } = validation.data;

    if (currentPassword === newPassword) {
      return NextResponse.json(
        {
          message:
            "Your new password must be different from your current password.",
        },
        { status: 400 },
      );
    }

    // Find authenticated user
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        passwordHash: true,
      },
    });

    if (!user) {
      return NextResponse.json({ message: "User not found." }, { status: 404 });
    }

    // Verify current password
    const passwordMatches = await comparePassword(
      currentPassword,
      user.passwordHash,
    );

    if (!passwordMatches) {
      return NextResponse.json(
        { message: "Your current password is incorrect." },
        { status: 400 },
      );
    }

    // Hash and save new password
    const newPasswordHash = await hashPassword(newPassword);

    await prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: newPasswordHash,
      },
    });

    return NextResponse.json({
      message: "Password changed successfully.",
    });
  } catch (error) {
    console.error("Change password error:", error);

    return NextResponse.json(
      { message: "Something went wrong while changing your password." },
      { status: 500 },
    );
  }
}
