import { ServiceUnavailableException } from "@nestjs/common";
import {
  DEFAULT_MAINTENANCE_MESSAGE,
  MAINTENANCE_MODE_CODE,
} from "./maintenance.constants";
import { MaintenanceMode, type MaintenanceScope } from "@prisma/client";

export class MaintenanceModeException extends ServiceUnavailableException {
  constructor(
    message = DEFAULT_MAINTENANCE_MESSAGE,
    mode: MaintenanceMode = MaintenanceMode.HARD,
    scope?: MaintenanceScope,
  ) {
    super({
      statusCode: 503,
      code: MAINTENANCE_MODE_CODE,
      message,
      maintenance: {
        mode,
        ...(scope ? { scope } : {}),
      },
    });
  }
}
