import { ServiceUnavailableException } from "@nestjs/common";
import {
  DEFAULT_MAINTENANCE_MESSAGE,
  MAINTENANCE_MODE_CODE,
} from "./maintenance.constants";

export class MaintenanceModeException extends ServiceUnavailableException {
  constructor(message = DEFAULT_MAINTENANCE_MESSAGE) {
    super({
      statusCode: 503,
      code: MAINTENANCE_MODE_CODE,
      message,
    });
  }
}
