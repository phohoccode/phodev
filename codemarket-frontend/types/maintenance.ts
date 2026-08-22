export interface MaintenanceStatus {
  enabled: boolean;
  message: string | null;
  startsAt: string | null;
  endsAt: string | null;
}

export interface SystemStatusResponse {
  maintenance: MaintenanceStatus;
}

export interface UpdateMaintenancePayload {
  enabled: boolean;
  message?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
}
