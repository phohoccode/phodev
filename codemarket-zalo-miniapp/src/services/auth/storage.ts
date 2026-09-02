import { nativeStorage } from "zmp-sdk";
import { DEV_AUTH_ENABLED } from "./adapters";

const ACCESS_TOKEN_KEY = "codemarket_access_token";
const REFRESH_TOKEN_KEY = "codemarket_refresh_token";
let memoryAccessToken: string | undefined;
let memoryRefreshToken: string | undefined;
const devBrowserStorageEnabled = DEV_AUTH_ENABLED;

function browserStorageValue(key: string): string | undefined {
  if (!devBrowserStorageEnabled) return undefined;
  try {
    return globalThis.sessionStorage.getItem(key) || undefined;
  } catch {
    return undefined;
  }
}

function read(key: string): string | undefined {
  try {
    const value = nativeStorage.getItem(key);
    if (value) return value;
  } catch {
    // The browser simulator may not provide native storage.
  }
  const browserValue = browserStorageValue(key);
  if (browserValue) return browserValue;
  return key === ACCESS_TOKEN_KEY ? memoryAccessToken : memoryRefreshToken;
}

function write(key: string, value: string): void {
  if (key === ACCESS_TOKEN_KEY) memoryAccessToken = value;
  if (key === REFRESH_TOKEN_KEY) memoryRefreshToken = value;
  if (devBrowserStorageEnabled) {
    try {
      globalThis.sessionStorage.setItem(key, value);
    } catch {
      /* simulator storage may be unavailable */
    }
  }
  try {
    nativeStorage.setItem(key, value);
  } catch {
    // The browser simulator does not provide native storage; auth remains in-memory there.
  }
}

function remove(key: string): void {
  if (key === ACCESS_TOKEN_KEY) memoryAccessToken = undefined;
  if (key === REFRESH_TOKEN_KEY) memoryRefreshToken = undefined;
  if (devBrowserStorageEnabled) {
    try {
      globalThis.sessionStorage.removeItem(key);
    } catch {
      /* simulator storage may be unavailable */
    }
  }
  try {
    nativeStorage.removeItem(key);
  } catch {
    // Native storage is unavailable outside the Zalo runtime.
  }
}

export const authStorage = {
  getAccessToken: () => read(ACCESS_TOKEN_KEY),
  getRefreshToken: () => read(REFRESH_TOKEN_KEY),
  setTokens(accessToken: string, refreshToken: string): void {
    write(ACCESS_TOKEN_KEY, accessToken);
    write(REFRESH_TOKEN_KEY, refreshToken);
  },
  clear(): void {
    remove(ACCESS_TOKEN_KEY);
    remove(REFRESH_TOKEN_KEY);
  },
};
