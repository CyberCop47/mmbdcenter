import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionIdentity } from "@/lib/session";
import { DEVICE_COOKIE_NAME, SESSION_COOKIE_NAME } from "@/lib/session-config";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorResponse(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(request: Request) {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const deviceId = cookieStore.get(DEVICE_COOKIE_NAME)?.value;
  const identity =
    sessionToken && deviceId
      ? await getSessionIdentity(sessionToken, deviceId)
      : null;

  if (!identity) {
    return errorResponse("Authentication required", 401);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("Request body must be valid JSON", 400);
  }

  if (!isRecord(body)) {
    return errorResponse("Invalid request body", 400);
  }

  const hasName = Object.hasOwn(body, "name");
  const hasCurrentPassword = Object.hasOwn(body, "currentPassword");
  const hasNewPassword = Object.hasOwn(body, "newPassword");
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const currentPassword =
    typeof body.currentPassword === "string" ? body.currentPassword : "";
  const newPassword =
    typeof body.newPassword === "string" ? body.newPassword : "";
  const changingPassword = hasCurrentPassword || hasNewPassword;

  if (!hasName && !changingPassword) {
    return errorResponse("Provide a name or password change", 400);
  }
  if (hasName && (!name || name.length > 100)) {
    return errorResponse("Name must be between 1 and 100 characters", 400);
  }
  if (
    changingPassword &&
    (!hasCurrentPassword || !hasNewPassword || !currentPassword || !newPassword)
  ) {
    return errorResponse("Current password and new password are required", 400);
  }
  if (changingPassword && newPassword.length < 8) {
    return errorResponse("New password must be at least 8 characters", 400);
  }
  if (
    changingPassword &&
    (Buffer.byteLength(currentPassword, "utf8") > 72 ||
      Buffer.byteLength(newPassword, "utf8") > 72)
  ) {
    return errorResponse("Passwords must be 72 UTF-8 bytes or fewer", 400);
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: identity.id },
      select: {
        isActivated: true,
        passwordHash: true,
        role: true,
        membershipType: true,
        membershipExpiresAt: true,
      },
    });

    if (!user?.isActivated || !user.passwordHash) {
      return errorResponse("Authentication required", 401);
    }
    if (
      user.role !== "ADMIN" &&
      user.membershipType !== "PERMANENT" &&
      (user.membershipType !== "MONTHLY" ||
        !user.membershipExpiresAt ||
        user.membershipExpiresAt <= new Date())
    ) {
      return errorResponse("An active membership is required", 403);
    }

    const data: { name?: string; passwordHash?: string } = {};
    if (hasName) data.name = name;

    if (changingPassword) {
      const currentPasswordIsValid = await bcrypt.compare(
        currentPassword,
        user.passwordHash,
      );
      if (!currentPasswordIsValid) {
        return errorResponse("Current password is incorrect", 400);
      }

      data.passwordHash = await bcrypt.hash(newPassword, 12);
    }

    const result = await prisma.user.updateMany({
      where: {
        id: identity.id,
        isActivated: true,
        ...(changingPassword ? { passwordHash: user.passwordHash } : {}),
      },
      data,
    });

    if (result.count !== 1) {
      return errorResponse(
        "Account changed while saving. Please try again.",
        409,
      );
    }

    return NextResponse.json(
      { success: true, ...(hasName ? { name } : {}) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Could not update account settings", error);
    return errorResponse("Could not update account settings", 500);
  }
}
