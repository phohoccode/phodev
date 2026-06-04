import { ConfigService } from "@nestjs/config";
import type { Response } from "express";
import type { CookieOptions } from "express-serve-static-core";

export const ACCESS_TOKEN_COOKIE = "access_token";
export const REFRESH_TOKEN_COOKIE = "refresh_token";

function isProduction(configService: ConfigService) {
  return configService.get<string>("NODE_ENV") === "production";
}

function cookieDomain(configService: ConfigService) {
  if (!isProduction(configService)) return undefined;
  return configService.get<string>("COOKIE_DOMAIN")?.trim() || ".phodev.xyz";
}

export function authCookieOptions(
  configService: ConfigService,
  maxAge?: number,
): CookieOptions {
  const production = isProduction(configService);
  const domain = cookieDomain(configService);
  return {
    httpOnly: true,
    secure: production,
    sameSite: "lax",
    path: "/",
    ...(maxAge ? { maxAge } : {}),
    ...(domain ? { domain } : {}),
  };
}

export function setAuthCookie(
  response: Response,
  configService: ConfigService,
  name: typeof ACCESS_TOKEN_COOKIE | typeof REFRESH_TOKEN_COOKIE,
  value: string,
  maxAge: number,
) {
  response.cookie(name, value, authCookieOptions(configService, maxAge));
}

export function clearAuthCookie(
  response: Response,
  configService: ConfigService,
  name: typeof ACCESS_TOKEN_COOKIE | typeof REFRESH_TOKEN_COOKIE,
) {
  response.clearCookie(name, authCookieOptions(configService));
}
