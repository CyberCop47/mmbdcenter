import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { normalizePhoneNumber } from "@/lib/phone";
import { prisma } from "@/lib/prisma";
import { getSessionIdentity } from "@/lib/session";
import { DEVICE_COOKIE_NAME, SESSION_COOKIE_NAME } from "@/lib/session-config";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorResponse(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

async function getAdminIdentity() {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const deviceId = cookieStore.get(DEVICE_COOKIE_NAME)?.value;
  const identity =
    sessionToken && deviceId
      ? await getSessionIdentity(sessionToken, deviceId)
      : null;

  if (!identity)
    return { error: "Authentication required", status: 401 } as const;
  if (identity.role !== "ADMIN") {
    return { error: "Administrator access required", status: 403 } as const;
  }

  return { identity } as const;
}

function getUserId(idValue: string) {
  const id = Number(idValue);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function PATCH(request: Request, context: RouteContext) {
  const authorization = await getAdminIdentity();
  if ("error" in authorization && typeof authorization.error === "string") {
    return errorResponse(authorization.error, authorization.status);
  }

  const id = getUserId((await context.params).id);
  if (!id) return errorResponse("Invalid user ID", 400);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("Request body must be valid JSON", 400);
  }
  if (!isRecord(body)) return errorResponse("Invalid request body", 400);

  const hasName = Object.hasOwn(body, "name");
  const hasPhone = Object.hasOwn(body, "phone");
  const hasDealership = Object.hasOwn(body, "dealership");
  const hasRole = Object.hasOwn(body, "role");
  const hasDeleted = Object.hasOwn(body, "isDeleted");
  const hasMembershipType = Object.hasOwn(body, "membershipType");
  const hasMembershipMonths = Object.hasOwn(body, "membershipMonths");
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const phone =
    typeof body.phone === "string" ? normalizePhoneNumber(body.phone) : "";
  const dealership =
    typeof body.dealership === "string" ? body.dealership.trim() : "";
  const deletionReason =
    typeof body.deletionReason === "string" ? body.deletionReason.trim() : "";
  const role =
    body.role === "ADMIN" || body.role === "STAFF" ? body.role : null;
  const membershipType =
    body.membershipType === "NONE" ||
    body.membershipType === "MONTHLY" ||
    body.membershipType === "PERMANENT"
      ? body.membershipType
      : null;
  const membershipMonths =
    typeof body.membershipMonths === "number" &&
    Number.isInteger(body.membershipMonths) &&
    body.membershipMonths >= 1 &&
    body.membershipMonths <= 12
      ? body.membershipMonths
      : null;

  if (
    !hasName &&
    !hasPhone &&
    !hasDealership &&
    !hasRole &&
    !hasDeleted &&
    !hasMembershipType
  ) {
    return errorResponse("Provide at least one account field to update", 400);
  }
  if (hasName && (!name || name.length > 100)) {
    return errorResponse("Name must be between 1 and 100 characters", 400);
  }
  if (hasPhone && (!phone || phone.length > 32)) {
    return errorResponse("Phone must be between 1 and 32 characters", 400);
  }
  if (hasDealership && (!dealership || dealership.length > 120)) {
    return errorResponse(
      "Showroom name must be between 1 and 120 characters",
      400,
    );
  }
  if (hasRole && !role) {
    return errorResponse("Role must be ADMIN or STAFF", 400);
  }
  if (hasMembershipType && !membershipType) {
    return errorResponse(
      "Membership type must be NONE, MONTHLY, or PERMANENT",
      400,
    );
  }
  if (
    hasMembershipMonths &&
    (!hasMembershipType ||
      membershipType !== "MONTHLY" ||
      membershipMonths === null)
  ) {
    return errorResponse(
      "Monthly membership requires a duration between 1 and 12 months",
      400,
    );
  }
  if (membershipType === "MONTHLY" && membershipMonths === null) {
    return errorResponse(
      "Monthly membership requires a duration between 1 and 12 months",
      400,
    );
  }
  if (hasDeleted && typeof body.isDeleted !== "boolean") {
    return errorResponse("isDeleted must be a boolean", 400);
  }
  if (
    hasDeleted &&
    body.isDeleted === true &&
    (!deletionReason || deletionReason.length > 500)
  ) {
    return errorResponse(
      "A deletion reason of 1 to 500 characters is required",
      400,
    );
  }

  const data: {
    name?: string;
    phone?: string;
    dealership?: string;
    role?: "ADMIN" | "STAFF";
    isDeleted?: boolean;
    deletedAt?: Date | null;
    deletionReason?: string | null;
    membershipType?: "NONE" | "MONTHLY" | "PERMANENT";
    membershipExpiresAt?: Date | null;
  } = {};
  if (hasName) data.name = name;
  if (hasPhone) data.phone = phone;
  if (hasDealership) data.dealership = dealership;
  if (hasRole && role) data.role = role;
  if (hasDeleted && typeof body.isDeleted === "boolean") {
    data.isDeleted = body.isDeleted;
    data.deletedAt = body.isDeleted ? new Date() : null;
    data.deletionReason = body.isDeleted ? deletionReason : null;
  }
  if (hasMembershipType && membershipType) {
    data.membershipType = membershipType;
  }

  try {
    const result = await prisma.$transaction(
      async (transaction) => {
        const target = await transaction.user.findUnique({
          where: { id },
          select: {
            id: true,
            role: true,
            isActivated: true,
            isDeleted: true,
            membershipType: true,
            membershipExpiresAt: true,
          },
        });
        if (!target)
          return { error: "Account not found", status: 404 } as const;

        if (
          target.isDeleted &&
          !(hasDeleted && body.isDeleted === false) &&
          (hasName || hasPhone || hasDealership || hasRole)
        ) {
          return {
            error: "Restore the account before editing its information",
            status: 409,
          } as const;
        }

        if (
          target.id === authorization.identity.id &&
          ((hasDeleted && body.isDeleted === true) ||
            (hasRole && role === "STAFF"))
        ) {
          return {
            error: "You cannot delete or demote your own account",
            status: 409,
          } as const;
        }

        if (hasPhone) {
          const deletedNumber = await transaction.deletedUserNumber.findUnique({
            where: { phone },
          });
          if (deletedNumber) {
            return {
              error: "This phone number was permanently deleted",
              status: 409,
            } as const;
          }
        }

        const removesActiveAdmin =
          target.isActivated &&
          !target.isDeleted &&
          target.role === "ADMIN" &&
          ((hasDeleted && body.isDeleted === true) ||
            (hasRole && role === "STAFF"));

        if (removesActiveAdmin) {
          const otherActiveAdmins = await transaction.user.count({
            where: {
              id: { not: target.id },
              role: "ADMIN",
              isActivated: true,
              isDeleted: false,
            },
          });
          if (otherActiveAdmins === 0) {
            return {
              error: "At least one active administrator must remain",
              status: 409,
            } as const;
          }
        }

        if (hasMembershipType && membershipType) {
          let membershipExpiresAt: Date | null = null;
          if (membershipType === "MONTHLY" && membershipMonths !== null) {
            const now = new Date();
            const activeExistingEnd =
              target.membershipType === "MONTHLY" &&
              target.membershipExpiresAt &&
              target.membershipExpiresAt > now
                ? target.membershipExpiresAt
                : now;
            membershipExpiresAt = new Date(activeExistingEnd);
            const originalDay = membershipExpiresAt.getUTCDate();
            membershipExpiresAt.setUTCDate(1);
            membershipExpiresAt.setUTCMonth(
              membershipExpiresAt.getUTCMonth() + membershipMonths,
            );
            const lastDay = new Date(
              Date.UTC(
                membershipExpiresAt.getUTCFullYear(),
                membershipExpiresAt.getUTCMonth() + 1,
                0,
              ),
            ).getUTCDate();
            membershipExpiresAt.setUTCDate(Math.min(originalDay, lastDay));
          }
          data.membershipExpiresAt = membershipExpiresAt;
        }

        await transaction.user.update({
          where: { id },
          data: {
            ...data,
            ...(hasDeleted && body.isDeleted === true && !target.isActivated
              ? {
                  activationCodeHash: null,
                  activationCodeEncrypted: null,
                  activationExpiresAt: null,
                }
              : {}),
          },
        });
        if (hasMembershipType && membershipType && membershipType !== "NONE") {
          await transaction.notification.create({
            data: {
              userId: id,
              type: "MEMBERSHIP",
              title: "Membership updated",
              message:
                membershipType === "PERMANENT"
                  ? "An administrator granted you permanent access."
                  : `An administrator granted you ${membershipMonths} month${membershipMonths === 1 ? "" : "s"} of access.`,
              href: "/membership",
            },
          });
        }
        if (hasDeleted && body.isDeleted === true) {
          await transaction.deviceSession.deleteMany({ where: { userId: id } });
        }

        return { success: true } as const;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    if ("error" in result && typeof result.error === "string") {
      return errorResponse(result.error, result.status);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return errorResponse(
        "That phone number or username is already in use",
        409,
      );
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return errorResponse("Account not found", 404);
    }

    console.error("Could not update managed account", error);
    return errorResponse("Could not update account", 500);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const authorization = await getAdminIdentity();
  if ("error" in authorization && typeof authorization.error === "string") {
    return errorResponse(authorization.error, authorization.status);
  }

  const id = getUserId((await context.params).id);
  if (!id) return errorResponse("Invalid user ID", 400);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("Request body must be valid JSON", 400);
  }
  if (!isRecord(body) || typeof body.confirmation !== "string") {
    return errorResponse(
      "Type the user's phone number to confirm deletion",
      400,
    );
  }
  const confirmation = body.confirmation.trim();

  try {
    const result = await prisma.$transaction(
      async (transaction) => {
        const user = await transaction.user.findUnique({
          where: { id },
          select: {
            id: true,
            phone: true,
            isDeleted: true,
            deletionReason: true,
            deletedAt: true,
          },
        });
        if (!user) return { error: "Account not found", status: 404 } as const;
        if (!user.isDeleted) {
          return {
            error: "Delete the account first before permanently removing it",
            status: 409,
          } as const;
        }
        if (confirmation !== user.phone) {
          return {
            error: "The confirmation phone number does not match",
            status: 400,
          } as const;
        }

        await transaction.deletedUserNumber.upsert({
          where: { phone: user.phone },
          create: {
            phone: user.phone,
            reason: user.deletionReason ?? "No reason recorded",
            deletedAt: user.deletedAt ?? new Date(),
          },
          update: {
            reason: user.deletionReason ?? "No reason recorded",
            deletedAt: user.deletedAt ?? new Date(),
          },
        });
        await transaction.user.delete({ where: { id } });

        return { success: true } as const;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    if ("error" in result && typeof result.error === "string") {
      return errorResponse(result.error, result.status);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return errorResponse("Account not found", 404);
    }

    console.error("Could not permanently delete account", error);
    return errorResponse("Could not permanently delete account", 500);
  }
}
