import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { RoleName } from "@prisma/client";
import type { Response } from "express";
import type { AuthenticatedUser } from "../auth/interfaces/jwt-payload.interface";
import { ROLES_KEY } from "../common/decorators/roles.decorator";
import { ALLOW_DURING_MAINTENANCE_KEY } from "./allow-during-maintenance.decorator";
import { DEFAULT_MAINTENANCE_MESSAGE } from "./maintenance.constants";
import { MaintenanceModeException } from "./maintenance-mode.exception";
import { MaintenanceService } from "./maintenance.service";

@Injectable()
export class MaintenanceGuard implements CanActivate {
  private readonly logger = new Logger(MaintenanceGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly maintenanceService: MaintenanceService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    if (request.method === "OPTIONS") return true;

    const allowed = this.reflector.getAllAndOverride<boolean>(
      ALLOW_DURING_MAINTENANCE_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (allowed) return true;

    const requiredRoles = this.reflector.getAllAndOverride<RoleName[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (requiredRoles?.length === 1 && requiredRoles[0] === RoleName.admin) {
      return true;
    }

    const user = request.user as AuthenticatedUser | undefined;
    if (user?.role === RoleName.admin) return true;

    try {
      const status = await this.maintenanceService.getStatus();
      if (!status.enabled) return true;

      this.setRetryAfter(context.switchToHttp().getResponse(), status.endsAt);
      throw new MaintenanceModeException(
        status.message ?? DEFAULT_MAINTENANCE_MESSAGE,
      );
    } catch (error) {
      if (error instanceof MaintenanceModeException) throw error;

      this.logger.error(
        JSON.stringify({
          event: "maintenance_check_failed_open",
          reason: error instanceof Error ? error.message : "unknown error",
        }),
      );
      return true;
    }
  }

  private setRetryAfter(response: Response, endsAt: string | null) {
    if (!endsAt) return;
    const seconds = Math.ceil((new Date(endsAt).getTime() - Date.now()) / 1000);
    if (seconds > 0) response.setHeader("Retry-After", String(seconds));
  }
}
