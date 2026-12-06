import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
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

export async function GET() {
  const authorization = await authorizeAdmin();
  const errorResponse = authorizationError(authorization);
  if (errorResponse) return errorResponse;

  try {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        phone: true,
        name: true,
        dealership: true,
        role: true,
        isActivated: true,
        activationExpiresAt: true,
        createdAt: true,
      },
    });

    return NextResponse.json(
      { users },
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

  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const dealership =
    typeof body.dealership === "string" ? body.dealership.trim() : "";
  if (!phone || phone.length > 32 || !dealership || dealership.length > 120) {
    return NextResponse.json(
      {
        error:
          "Phone (max 32 characters) and dealership (max 120) are required",
      },
      { status: 400 },
    );
  }

  const activationCode = createOpaqueToken();
  const activationCodeHash = hashToken(activationCode);
  const activationExpiresAt = new Date(Date.now() + ACTIVATION_CODE_TTL_MS);

  try {
    const existing = await prisma.user.findUnique({
      where: { phone },
      select: { id: true, isActivated: true, passwordHash: true, role: true },
    });

    if (
      existing &&
      (existing.isActivated ||
        existing.passwordHash ||
        existing.role !== "STAFF")
    ) {
      return NextResponse.json(
        { error: "This phone number already belongs to an active account" },
        { status: 409 },
      );
    }

    if (existing) {
      const updated = await prisma.user.updateMany({
        where: {
          id: existing.id,
          isActivated: false,
          passwordHash: null,
          role: "STAFF",
        },
        data: { dealership, activationCodeHash, activationExpiresAt },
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
