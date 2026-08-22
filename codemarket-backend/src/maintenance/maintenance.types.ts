import type { MaintenanceMode, MaintenanceScope } from "@prisma/client";

export type MaintenanceLifecycleState =
  | "OFF"
  | "SCHEDULED_NOT_STARTED"
  | "ACTIVE_HARD"
  | "ACTIVE_READ_ONLY"
  | "ACTIVE_PARTIAL"
  | "SCHEDULE_EXPIRED";

export type MaintenanceStatus = {
  /** Compatibility field: true only while HARD maintenance is effective. */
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
};

export type ConfiguredMaintenanceState = {
  mode: MaintenanceMode;
  message: string | null;
  startsAt: string | null;
  endsAt: string | null;
  blockedScopes: MaintenanceScope[];
};
