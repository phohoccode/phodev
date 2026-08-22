import { SetMetadata } from "@nestjs/common";
import { MaintenanceScope } from "@prisma/client";

export const MAINTENANCE_SCOPES_KEY = "maintenanceScopes";

export const MaintenanceScopes = (...scopes: MaintenanceScope[]) =>
  SetMetadata(MAINTENANCE_SCOPES_KEY, scopes);
