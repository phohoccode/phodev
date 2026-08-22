import { apiRequest } from "./api";
import type {
  MaintenanceStatus,
  SystemStatusResponse,
  UpdateMaintenancePayload,
} from "@/types/maintenance";

export const maintenanceApi = {
  publicStatus() {
    return apiRequest<SystemStatusResponse>("/system/status", {
      cache: "no-store",
      skipMaintenanceRedirect: true,
    });
  },
  adminStatus() {
    return apiRequest<MaintenanceStatus>("/admin/system/maintenance", {
      cache: "no-store",
      skipMaintenanceRedirect: true,
    });
  },
  update(payload: UpdateMaintenancePayload) {
    return apiRequest<MaintenanceStatus>("/admin/system/maintenance", {
      method: "PUT",
      body: JSON.stringify(payload),
      skipMaintenanceRedirect: true,
    });
  },
};
