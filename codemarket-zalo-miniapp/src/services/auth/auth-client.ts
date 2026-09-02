import { getAccessToken } from "zmp-sdk";
import { apiClient } from "@/services/api";
import { ApiError } from "@/services/api/errors";
import type { AuthSessionResponse } from "./types";

export async function getZaloAccessToken(): Promise<string> {
  const accessToken = (await getAccessToken()).trim();
  if (!accessToken || accessToken === "DEFAULT ACCESS TOKEN") {
    throw new ApiError(
      "Không thể lấy thông tin xác thực từ Zalo. Hãy mở Mini App trong ứng dụng Zalo.",
      { kind: "unexpected", code: "ZALO_AUTH_FAILED" },
    );
  }
  return accessToken;
}

export async function loginWithZalo(): Promise<AuthSessionResponse> {
  const accessToken = await getZaloAccessToken();
  return loginWithZaloToken(accessToken);
}

export function loginWithZaloToken(
  accessToken: string,
): Promise<AuthSessionResponse> {
  return apiClient.post<AuthSessionResponse>("/auth/zalo/miniapp", {
    accessToken,
  });
}

export function linkZaloAccount(
  accessToken: string,
  email: string,
  password: string,
): Promise<AuthSessionResponse> {
  return apiClient.post<AuthSessionResponse>("/auth/zalo/link", {
    accessToken,
    email,
    password,
  });
}

export function refreshCodeMarketSession(
  refreshToken: string,
): Promise<AuthSessionResponse> {
  return apiClient.post<AuthSessionResponse>("/auth/zalo/refresh", {
    refreshToken,
  });
}

export function logoutCodeMarketSession(
  refreshToken: string,
): Promise<{ message: string }> {
  return apiClient.post<{ message: string }>("/auth/zalo/logout", {
    refreshToken,
  });
}

export function getCurrentUser(): Promise<AuthSessionResponse["user"]> {
  return apiClient.get<AuthSessionResponse["user"]>("/auth/me");
}
