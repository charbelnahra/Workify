
import jwt from "jsonwebtoken";
import type { NextRequest } from "next/server";

export const AUTH_COOKIE_NAME = "auth_token";

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }

  return secret;
}

export function generateToken(userId: string): string {
  return jwt.sign(
    { userId },
    getJwtSecret(),
    { expiresIn: "7d" }
  );
}

export function verifyToken(token: string): string | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret(), {
  algorithms: ["HS256"],
});

    if (
      typeof decoded === "string" ||
      typeof decoded.userId !== "string"
    ) {
      return null;
    }

    return decoded.userId;
  } catch {
    return null;
  }
}

export function getAuthenticatedUserId(
  request: NextRequest
): string | null {
  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;

  if (!token) {
    return null;
  }

  return verifyToken(token);
}
