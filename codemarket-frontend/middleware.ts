import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import type { UserRole } from "./types/user";
import {
  isMaintenanceExemptPath,
  MAINTENANCE_PATH,
} from "./lib/maintenance-paths";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";
const MAINTENANCE_STATUS_TIMEOUT_MS = 1500;

function readRole(token?: string): UserRole | null {
  if (!token) return null;
  try {
    const rawPayload = token
      .split(".")[1]
      ?.replace(/-/g, "+")
      .replace(/_/g, "/");
    const payload = rawPayload
      ? rawPayload.padEnd(
          rawPayload.length + ((4 - (rawPayload.length % 4)) % 4),
          "=",
        )
      : undefined;
    if (!payload) return null;
    const decoded = JSON.parse(atob(payload)) as {
      role?: UserRole;
      exp?: number;
    };
    if (decoded.exp && decoded.exp * 1000 < Date.now()) return null;
    return decoded.role ?? null;
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get("access_token")?.value;
  const hasRefreshToken = Boolean(request.cookies.get("refresh_token")?.value);
  const role = readRole(token);

  if (!isMaintenanceExemptPath(pathname) && (await hardMaintenanceIsActive())) {
    const response = NextResponse.redirect(
      new URL(MAINTENANCE_PATH, request.url),
    );
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }

  if (pathname.startsWith("/dashboard") && !role) {
    if (hasRefreshToken) return withNoIndex(NextResponse.next(), pathname);
    return redirectLogin(request);
  }

  if (pathname.startsWith("/messages") && !role) {
    if (hasRefreshToken) return withNoIndex(NextResponse.next(), pathname);
    return redirectLogin(request);
  }

  if (
    (pathname === "/cart" ||
      pathname.startsWith("/cart/") ||
      pathname === "/checkout" ||
      pathname.startsWith("/checkout/")) &&
    !role
  ) {
    if (hasRefreshToken) return withNoIndex(NextResponse.next(), pathname);
    return redirectLogin(request);
  }

  if ((pathname === "/seller" || pathname.startsWith("/seller/")) && !role) {
    if (hasRefreshToken) return withNoIndex(NextResponse.next(), pathname);
    return redirectLogin(request);
  }

  if (pathname.startsWith("/admin") && role !== "admin") {
    if (!role && hasRefreshToken)
      return withNoIndex(NextResponse.next(), pathname);
    return role
      ? NextResponse.redirect(new URL("/dashboard", request.url))
      : redirectLogin(request);
  }

  return withNoIndex(NextResponse.next(), pathname);
}

async function hardMaintenanceIsActive() {
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    MAINTENANCE_STATUS_TIMEOUT_MS,
  );

  try {
    const response = await fetch(`${API_BASE_URL}/system/status`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) return false;
    const payload = (await response.json()) as {
      maintenance?: { enabled?: unknown; mode?: unknown; active?: unknown };
    };
    if (payload.maintenance?.mode !== undefined) {
      return (
        payload.maintenance.mode === "HARD" &&
        payload.maintenance.active === true
      );
    }
    return payload.maintenance?.enabled === true;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

function redirectLogin(request: NextRequest) {
  const url = new URL("/login", request.url);
  url.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(url);
}

const NO_INDEX_PATHS = [
  "/account",
  "/admin",
  "/auth",
  "/cart",
  "/checkout",
  "/dashboard",
  "/forgot-password",
  "/login",
  "/messages",
  "/maintenance",
  "/register",
  "/resend-verification-email",
  "/reset-password",
  "/seller",
  "/verify-email",
];

function withNoIndex(response: NextResponse, pathname: string) {
  if (
    NO_INDEX_PATHS.some(
      (path) => pathname === path || pathname.startsWith(`${path}/`),
    )
  ) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  if (pathname === "/account/connect-messenger") {
    response.headers.set("Referrer-Policy", "no-referrer");
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|images|favicon.ico|robots.txt|sitemap.xml).*)",
  ],
};
