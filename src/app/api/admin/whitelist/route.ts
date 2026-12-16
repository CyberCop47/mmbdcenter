import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import {
  decryptActivationCode,
  encryptActivationCode,
} from "@/lib/activation-codes";
import { normalizePhoneNumber } from "@/lib/phone";
import { prisma } from "@/lib/prisma";
import {
  createOpaqueToken,
  getSessionIdentity,
  hashToken,
} from "@/lib/session";
import { DEVICE_COOKIE_NAME, SESSION_COOKIE_NAME } from "@/lib/session-config";

const ACTIVATION_CODE_TTL_MS = 24 * 60 * 60 * 1000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function authorizeAdmin() {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const deviceId = cookieStore.get(DEVICE_COOKIE_NAME)?.value;

  if (!sessionToken || !deviceId) {
    return { error: "Authentication required", status: 401 } as const;
  }

  const identity = await getSessionIdentity(sessionToken, deviceId);
  if (!identity) {
    return { error: "Authentication required", status: 401 } as const;
  }
  if (identity.role !== "ADMIN") {
    return { error: "Administrator access required", status: 403 } as const;
  }

  return { identity } as const;
}

function authorizationError(
  result: Awaited<ReturnType<typeof authorizeAdmin>>,
) {
  if ("error" in result) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status },
    );
  }
  return null;
}

export async function GET(request: Request) {
  const authorization = await authorizeAdmin();
  const errorResponse = authorizationError(authorization);
  if (errorResponse) return errorResponse;

  try {
    const revealCodes =
      new URL(request.url).searchParams.get("revealCodes") === "true";
    const now = new Date();
    const [users, reports] = await Promise.all([
      prisma.user.findMany({
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          phone: true,
          name: true,
          username: true,
          dealership: true,
          role: true,
          isActivated: true,
          isDeleted: true,
          deletedAt: true,
          deletionReason: true,
          activationCodeEncrypted: revealCodes,
          activationExpiresAt: true,
          createdAt: true,
          membershipType: true,
          membershipExpiresAt: true,
        },
      }),
      prisma.vehicleReport.findMany({
        select: {
          reporterId: true,
          status: true,
          vehicle: { select: { ownerId: true } },
        },
      }),
    ]);

    const reportStats = new Map<
      number,
      { submitted: number; against: number; dismissed: number; upheld: number }
    >();
    for (const user of users) {
      reportStats.set(user.id, {
        submitted: 0,
        against: 0,
        dismissed: 0,
        upheld: 0,
      });
    }
    for (const report of reports) {
      const reporterStats = reportStats.get(report.reporterId);
      if (reporterStats) {
        reporterStats.submitted += 1;
        if (report.status === "DISMISSED") reporterStats.dismissed += 1;
        if (report.status === "UPHELD") reporterStats.upheld += 1;
      }
      const ownerId = report.vehicle.ownerId;
      if (ownerId !== null) {
        const ownerStats = reportStats.get(ownerId);
        if (ownerStats) ownerStats.against += 1;
      }
    }

    return NextResponse.json(
      {
        users: users.map((user) => {
          const { activationCodeEncrypted, ...publicUser } = user;
          const codeIsValid =
            !user.isActivated &&
            !user.isDeleted &&
            user.activationExpiresAt !== null &&
            user.activationExpiresAt > now;

          return {
            ...publicUser,
            ...(revealCodes
              ? {
                  activationCode:
                    codeIsValid && activationCodeEncrypted
                      ? decryptActivationCode(activationCodeEncrypted)
                      : null,
                }
              : {}),
            reportStats: reportStats.get(user.id) ?? {
              submitted: 0,
              against: 0,
              dismissed: 0,
              upheld: 0,
            },
          };
        }),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Could not list authorized accounts", error);
    return NextResponse.json(
      { error: "Could not load authorized accounts" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const authorization = await authorizeAdmin();
  const errorResponse = authorizationError(authorization);
  if (errorResponse) return errorResponse;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON" },
      { status: 400 },
    );
  }

  if (!isRecord(body)) {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 },
    );
  }

  const phone =
    typeof body.phone === "string" ? normalizePhoneNumber(body.phone) : "";
  const dealership =
    typeof body.dealership === "string" ? body.dealership.trim() : "";
  const reissue = body.reissue === true;
  const overrideDeleted = body.overrideDeleted === true;
  if (!phone || phone.length > 32 || !dealership || dealership.length > 120) {
    return NextResponse.json(
      {
        error:
          "Phone (max 32 characters) and dealership (max 120) are required",
      },
      { status: 400 },
    );
  }

  if (reissue && overrideDeleted) {
    return NextResponse.json(
      { error: "Code reissue and deleted-number override cannot be combined" },
      { status: 400 },
    );
  }

  try {
    const existing = await prisma.user.findUnique({
      where: { phone },
      select: {
        id: true,
        phone: true,
        name: true,
        username: true,
        dealership: true,
        role: true,
        isActivated: true,
        isDeleted: true,
        deletedAt: true,
        deletionReason: true,
        passwordHash: true,
      },
    });

    const deletedNumber = await prisma.deletedUserNumber.findUnique({
      where: { phone },
    });
    const numberWasDeleted = existing?.isDeleted || Boolean(deletedNumber);

    if (numberWasDeleted && !overrideDeleted) {
      return NextResponse.json(
        existing?.isDeleted
          ? {
              error: "This number was deleted",
              deletedUser: {
                phone: existing.phone,
                name: existing.name,
                username: existing.username,
                dealership: existing.dealership,
                reason: existing.deletionReason,
                deletedAt: existing.deletedAt,
              },
            }
          : {
              error: "This number was permanently deleted",
              deletedNumber,
            },
        { status: 409 },
      );
    }

    if (overrideDeleted && !numberWasDeleted) {
      if (existing) {
        return NextResponse.json(
          {
            error: "This number is already registered",
            existingUser: {
              phone: existing.phone,
              name: existing.name,
              username: existing.username,
              dealership: existing.dealership,
              role: existing.role,
              isActivated: existing.isActivated,
            },
          },
          { status: 409 },
        );
      }

      return NextResponse.json(
        { error: "This number is no longer marked as deleted. Try again." },
        { status: 409 },
      );
    }

    if (existing && !existing.isDeleted && !reissue) {
      return NextResponse.json(
        {
          error: "This number is already registered",
          existingUser: {
            phone: existing.phone,
            name: existing.name,
            username: existing.username,
            dealership: existing.dealership,
            role: existing.role,
            isActivated: existing.isActivated,
          },
        },
        { status: 409 },
      );
    }

    if (
      reissue &&
      (!existing ||
        existing.isActivated ||
        existing.isDeleted ||
        existing.passwordHash ||
        existing.role !== "STAFF")
    ) {
      return NextResponse.json(
        { error: "An activation code cannot be reissued for this account" },
        { status: 409 },
      );
    }

    const activationCode = createOpaqueToken();
    const activationCodeHash = hashToken(activationCode);
    const activationCodeEncrypted = encryptActivationCode(activationCode);
    const activationExpiresAt = new Date(Date.now() + ACTIVATION_CODE_TTL_MS);

    if (overrideDeleted && existing?.isDeleted) {
      const restored = await prisma.$transaction(async (transaction) => {
        const updated = await transaction.user.updateMany({
          where: { id: existing.id, isDeleted: true },
          data: {
            name: null,
            username: null,
            passwordHash: null,
            dealership,
            role: "STAFF",
            isActivated: false,
            isDeleted: false,
            deletedAt: null,
            deletionReason: null,
            activationCodeHash,
            activationCodeEncrypted,
            activationExpiresAt,
          },
        });
        if (updated.count !== 1) return false;

        await transaction.deletedUserNumber.deleteMany({ where: { phone } });
        await transaction.deviceSession.deleteMany({
          where: { userId: existing.id },
        });
        return true;
      });

      if (!restored) {
        return NextResponse.json(
          { error: "The deleted account changed; reload and try again" },
          { status: 409 },
        );
      }
    } else if (overrideDeleted && deletedNumber) {
      const created = await prisma.$transaction(async (transaction) => {
        const removed = await transaction.deletedUserNumber.deleteMany({
          where: { phone },
        });
        if (removed.count !== 1) return false;

        await transaction.user.create({
          data: {
            phone,
            dealership,
            activationCodeHash,
            activationCodeEncrypted,
            activationExpiresAt,
          },
        });
        return true;
      });

      if (!created) {
        return NextResponse.json(
          { error: "The deleted number changed; reload and try again" },
          { status: 409 },
        );
      }
    } else if (existing) {
      const updated = await prisma.user.updateMany({
        where: {
          id: existing.id,
          isActivated: false,
          isDeleted: false,
          passwordHash: null,
          role: "STAFF",
        },
        data: {
          dealership,
          activationCodeHash,
          activationCodeEncrypted,
          activationExpiresAt,
        },
      });

      if (updated.count !== 1) {
        return NextResponse.json(
          { error: "The account changed; reload and try again" },
          { status: 409 },
        );
      }
    } else {
      await prisma.user.create({
        data: {
          phone,
          dealership,
          activationCodeHash,
          activationCodeEncrypted,
          activationExpiresAt,
        },
      });
    }

    return NextResponse.json(
      {
        success: true,
        activationCode,
        expiresAt: activationExpiresAt.toISOString(),
        instruction:
          "Give this code directly to the verified user in person. It can be used once.",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const existingUser = await prisma.user.findUnique({
        where: { phone },
        select: {
          phone: true,
          name: true,
          username: true,
          dealership: true,
          role: true,
          isActivated: true,
          isDeleted: true,
          deletionReason: true,
          deletedAt: true,
        },
      });
      if (existingUser) {
        return NextResponse.json(
          existingUser.isDeleted
            ? {
                error: "This number was deleted",
                deletedUser: {
                  phone: existingUser.phone,
                  name: existingUser.name,
                  username: existingUser.username,
                  dealership: existingUser.dealership,
                  reason: existingUser.deletionReason,
                  deletedAt: existingUser.deletedAt,
                },
              }
            : {
                error: "This number is already registered",
                existingUser,
              },
          { status: 409 },
        );
      }

      const deletedNumber = await prisma.deletedUserNumber.findUnique({
        where: { phone },
      });
      if (deletedNumber) {
        return NextResponse.json(
          {
            error: "This number was permanently deleted",
            deletedNumber,
          },
          { status: 409 },
        );
      }

      return NextResponse.json(
        { error: "This phone number is already registered" },
        { status: 409 },
      );
    }

    console.error("Could not authorize phone number", error);
    return NextResponse.json(
      { error: "Could not authorize phone number" },
      { status: 500 },
    );
  }
}
