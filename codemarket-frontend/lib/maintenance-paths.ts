export const MAINTENANCE_MODE_CODE = "MAINTENANCE_MODE";
export const MAINTENANCE_PATH = "/maintenance";

const exactExemptPaths = new Set([
  MAINTENANCE_PATH,
  "/login",
  "/auth/callback",
  "/terms",
  "/privacy",
  "/refund-policy",
  "/seller-policy",
  "/checkout/success",
  "/checkout/cancel",
]);

export function isMaintenanceExemptPath(pathname: string) {
  return (
    exactExemptPaths.has(pathname) ||
    pathname.startsWith("/admin/") ||
    pathname === "/admin"
  );
}

export function shouldRedirectToMaintenance(pathname: string) {
  return !isMaintenanceExemptPath(pathname);
}

export function isMaintenanceErrorPayload(payload: unknown) {
  return (
    Boolean(payload) &&
    typeof payload === "object" &&
    (payload as { code?: unknown }).code === MAINTENANCE_MODE_CODE
  );
}

export function isMaintenanceErrorResponse(status: number, payload: unknown) {
  return status === 503 && isMaintenanceErrorPayload(payload);
}
