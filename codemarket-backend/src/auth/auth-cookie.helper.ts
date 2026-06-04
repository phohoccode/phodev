import { ConfigService } from "@nestjs/config";
import type { Response } from "express";
import type { CookieOptions } from "express-serve-static-core";

export const ACCESS_TOKEN_COOKIE = "access_token";
export const REFRESH_TOKEN_COOKIE = "refresh_token";

function isProduction(configService: ConfigService) {
  return configService.get<string>("NODE_ENV") === "production";
}

export function authCookieOptions(
  configService: ConfigService,
  maxAge?: number,
): CookieOptions {
  const production = isProduction(configService);
  return {
    httpOnly: true,
    secure: production,
    sameSite: production ? "none" : "lax",
    path: "/",
    ...(maxAge ? { maxAge } : {}),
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
