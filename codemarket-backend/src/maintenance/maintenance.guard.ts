import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { MaintenanceMode, MaintenanceScope, RoleName } from "@prisma/client";
import type { Response } from "express";
import type { AuthenticatedUser } from "../auth/interfaces/jwt-payload.interface";
import { ROLES_KEY } from "../common/decorators/roles.decorator";
import { ALLOW_DURING_READ_ONLY_KEY } from "./allow-during-read-only.decorator";
import { ALLOW_DURING_MAINTENANCE_KEY } from "./allow-during-maintenance.decorator";
import {
  DEFAULT_MAINTENANCE_MESSAGE,
  DEFAULT_READ_ONLY_MESSAGE,
  DEFAULT_SCOPE_MESSAGES,
} from "./maintenance.constants";
import { MaintenanceModeException } from "./maintenance-mode.exception";
import { MAINTENANCE_SCOPES_KEY } from "./maintenance-scope.decorator";
import { MaintenanceService } from "./maintenance.service";
import type { MaintenanceStatus } from "./maintenance.types";

const SAFE_READ_METHODS = new Set(["GET", "HEAD"]);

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

    if (this.isAlwaysAllowed(context)) return true;
    if (this.isAdminOnlyRoute(context)) return true;

    const user = request.user as AuthenticatedUser | undefined;
    if (user?.role === RoleName.admin) return true;

    try {
      const status = await this.maintenanceService.getStatus();
      if (!status.active) return true;

      const blockedScope = this.blockedScope(context, status);
      if (
        status.mode === MaintenanceMode.READ_ONLY &&
        (SAFE_READ_METHODS.has(request.method) || this.isReadOnlyAllowed(context))
      ) {
        return true;
      }
      if (status.mode === MaintenanceMode.PARTIAL && !blockedScope) {
        return true;
      }

      this.setRetryAfter(context.switchToHttp().getResponse(), status.endsAt);
      throw new MaintenanceModeException(
        status.message ?? this.defaultMessage(status.mode, blockedScope),
        status.mode,
        blockedScope,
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

  private isAlwaysAllowed(context: ExecutionContext) {
    return Boolean(
      this.reflector.getAllAndOverride<boolean>(
        ALLOW_DURING_MAINTENANCE_KEY,
        [context.getHandler(), context.getClass()],
      ),
    );
  }

  private isAdminOnlyRoute(context: ExecutionContext) {
    const roles = this.reflector.getAllAndOverride<RoleName[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    return roles?.length === 1 && roles[0] === RoleName.admin;
  }

  private isReadOnlyAllowed(context: ExecutionContext) {
    return Boolean(
      this.reflector.getAllAndOverride<boolean>(ALLOW_DURING_READ_ONLY_KEY, [
        context.getHandler(),
        context.getClass(),
      ]),
    );
  }

  private blockedScope(
    context: ExecutionContext,
    status: MaintenanceStatus,
  ): MaintenanceScope | undefined {
    if (status.mode !== MaintenanceMode.PARTIAL) return undefined;
    const routeScopes = this.reflector.getAllAndMerge<MaintenanceScope[]>(
      MAINTENANCE_SCOPES_KEY,
      [context.getHandler(), context.getClass()],
    );
    return routeScopes?.find((scope) => status.blockedScopes.includes(scope));
  }

  private defaultMessage(
    mode: MaintenanceMode,
    scope?: MaintenanceScope,
  ) {
    if (mode === MaintenanceMode.READ_ONLY) return DEFAULT_READ_ONLY_MESSAGE;
    if (scope) return DEFAULT_SCOPE_MESSAGES[scope];
    return DEFAULT_MAINTENANCE_MESSAGE;
  }

  private setRetryAfter(response: Response, endsAt: string | null) {
    if (!endsAt) return;
    const seconds = Math.ceil((new Date(endsAt).getTime() - Date.now()) / 1000);
    if (seconds > 0) response.setHeader("Retry-After", String(seconds));
  }
}
