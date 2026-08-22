import { BadRequestException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";
import { UpdateMaintenanceDto } from "./dto/update-maintenance.dto";
import {
  DEFAULT_MAINTENANCE_CACHE_TTL_MS,
  MAINTENANCE_SETTING_KEY,
} from "./maintenance.constants";
import type { MaintenanceStatus } from "./maintenance.types";

type CachedStatus = {
  status: MaintenanceStatus;
  expiresAt: number;
};

@Injectable()
export class MaintenanceService {
  private cache: CachedStatus | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async getStatus(): Promise<MaintenanceStatus> {
    if (this.cache && this.cache.expiresAt > Date.now()) {
      return this.cache.status;
    }

    const setting = await this.prisma.maintenanceSetting.findUnique({
      where: { key: MAINTENANCE_SETTING_KEY },
    });
    const status = setting ? this.serialize(setting) : this.defaultStatus();
    this.setCache(status);
    return status;
  }

  async isEnabled() {
    return (await this.getStatus()).enabled;
  }

  async enable(
    actorId: string,
    options: Omit<UpdateMaintenanceDto, "enabled"> = {},
  ) {
    return this.update(actorId, { ...options, enabled: true });
  }

  async disable(actorId: string) {
    return this.update(actorId, { enabled: false });
  }

  async update(actorId: string, dto: UpdateMaintenanceDto) {
    const status = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.maintenanceSetting.findUnique({
        where: { key: MAINTENANCE_SETTING_KEY },
      });
      const current = existing
        ? this.serialize(existing)
        : this.defaultStatus();
      const next: MaintenanceStatus = {
        enabled: dto.enabled,
        message:
          dto.message === undefined
            ? current.message
            : this.normalizeMessage(dto.message),
        startsAt:
          dto.startsAt === undefined
            ? current.startsAt
            : this.normalizeDate(dto.startsAt),
        endsAt:
          dto.endsAt === undefined
            ? current.endsAt
            : this.normalizeDate(dto.endsAt),
      };

      this.validateSchedule(next.startsAt, next.endsAt);

      await tx.maintenanceSetting.upsert({
        where: { key: MAINTENANCE_SETTING_KEY },
        create: {
          key: MAINTENANCE_SETTING_KEY,
          enabled: next.enabled,
          message: next.message,
          startsAt: next.startsAt ? new Date(next.startsAt) : null,
          endsAt: next.endsAt ? new Date(next.endsAt) : null,
        },
        update: {
          enabled: next.enabled,
          message: next.message,
          startsAt: next.startsAt ? new Date(next.startsAt) : null,
          endsAt: next.endsAt ? new Date(next.endsAt) : null,
        },
      });

      if (!this.sameStatus(current, next)) {
        const action =
          current.enabled !== next.enabled
            ? next.enabled
              ? "admin.maintenance.enabled"
              : "admin.maintenance.disabled"
            : "admin.maintenance.updated";
        await tx.auditLog.create({
          data: {
            actorId,
            action,
            entityType: "maintenance_setting",
            entityId: MAINTENANCE_SETTING_KEY,
            metadata: {
              enabled: next.enabled,
              hasMessage: Boolean(next.message),
              startsAt: next.startsAt,
              endsAt: next.endsAt,
            },
          },
        });
      }

      return next;
    });

    this.setCache(status);
    return status;
  }

  invalidateCache() {
    this.cache = null;
  }

  private defaultStatus(): MaintenanceStatus {
    return {
      enabled: false,
      message: null,
      startsAt: null,
      endsAt: null,
    };
  }

  private serialize(setting: {
    enabled: boolean;
    message: string | null;
    startsAt: Date | null;
    endsAt: Date | null;
  }): MaintenanceStatus {
    return {
      enabled: setting.enabled,
      message: setting.message,
      startsAt: setting.startsAt?.toISOString() ?? null,
      endsAt: setting.endsAt?.toISOString() ?? null,
    };
  }

  private normalizeMessage(value: string | null) {
    if (value === null) return null;
    return value.trim() || null;
  }

  private normalizeDate(value: string | null) {
    return value ? new Date(value).toISOString() : null;
  }

  private validateSchedule(startsAt: string | null, endsAt: string | null) {
    if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
      throw new BadRequestException(
        "Thời gian kết thúc bảo trì phải sau thời gian bắt đầu.",
      );
    }
  }

  private sameStatus(a: MaintenanceStatus, b: MaintenanceStatus) {
    return (
      a.enabled === b.enabled &&
      a.message === b.message &&
      a.startsAt === b.startsAt &&
      a.endsAt === b.endsAt
    );
  }

  private setCache(status: MaintenanceStatus) {
    this.cache = {
      status,
      expiresAt: Date.now() + this.cacheTtlMs(),
    };
  }

  private cacheTtlMs() {
    const configured = Number(
      this.config.get<string>("MAINTENANCE_CACHE_TTL_MS") ??
        DEFAULT_MAINTENANCE_CACHE_TTL_MS,
    );
    if (!Number.isFinite(configured) || configured < 0) {
      return DEFAULT_MAINTENANCE_CACHE_TTL_MS;
    }
    return Math.min(configured, 10_000);
  }
}
