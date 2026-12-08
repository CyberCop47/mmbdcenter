import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  DEVICE_COOKIE_NAME,
  getDeviceCookieOptions,
  SESSION_COOKIE_NAME,
} from "@/lib/session-config";

export function proxy(request: NextRequest) {
  const sessionToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const deviceId = request.cookies.get(DEVICE_COOKIE_NAME)?.value;
  const { pathname } = request.nextUrl;

  const publicPaths = new Set([
    "/login",
    "/activate",
    "/forget",
    "/api/auth/login",
    "/api/auth/activate",
    "/api/auth/logout",
    "/api/admin/whitelist",
    "/api/admin/users",
    "/api/admin/users/",
    "/api/user/settings",
  ]);

  if (
    publicPaths.has(pathname) ||
    pathname === "/api/admin/users" ||
    pathname.startsWith("/api/admin/users/")
  ) {
    return NextResponse.next();
  }

  if (!sessionToken || !deviceId) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const response = NextResponse.next();
  response.cookies.set(DEVICE_COOKIE_NAME, deviceId, getDeviceCookieOptions());

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
