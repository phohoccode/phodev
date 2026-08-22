export type MaintenanceMode = "OFF" | "HARD" | "READ_ONLY" | "PARTIAL";

export type MaintenanceScope =
  | "CHECKOUT"
  | "CHAT"
  | "UPLOADS"
  | "SELLER_OPERATIONS"
  | "REVIEWS_REPORTS"
  | "DOWNLOADS";

export type MaintenanceLifecycleState =
  | "OFF"
  | "SCHEDULED_NOT_STARTED"
  | "ACTIVE_HARD"
  | "ACTIVE_READ_ONLY"
  | "ACTIVE_PARTIAL"
  | "SCHEDULE_EXPIRED";

export interface MaintenanceStatus {
  enabled: boolean;
  active: boolean;
  mode: MaintenanceMode;
  configuredMode: MaintenanceMode;
  state: MaintenanceLifecycleState;
  message: string | null;
  startsAt: string | null;
  endsAt: string | null;
  blockedScopes: MaintenanceScope[];
  nextTransitionAt: string | null;
}

export interface SystemStatusResponse {
  maintenance: MaintenanceStatus;
}

export interface UpdateMaintenancePayload {
  enabled?: boolean;
  mode?: MaintenanceMode;
  message?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  blockedScopes?: MaintenanceScope[];
}
