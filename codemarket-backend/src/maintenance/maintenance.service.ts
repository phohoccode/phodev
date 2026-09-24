import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { MaintenanceMode, MaintenanceScope, Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { UpdateMaintenanceDto } from "./dto/update-maintenance.dto";
import {
  DEFAULT_MAINTENANCE_CACHE_TTL_MS,
  MAINTENANCE_SETTING_KEY,
} from "./maintenance.constants";
import type {
  ConfiguredMaintenanceState,
  MaintenanceLifecycleState,
  MaintenanceStatus,
} from "./maintenance.types";

type CachedSetting = {
  setting: ConfiguredMaintenanceState;
  expiresAt: number;
};

const VALID_SCOPES = new Set<MaintenanceScope>(Object.values(MaintenanceScope));

@Injectable()
export class MaintenanceService {
  private readonly logger = new Logger(MaintenanceService.name);
  private cache: CachedSetting | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async getStatus(): Promise<MaintenanceStatus> {
    return this.resolveEffectiveState(await this.getConfiguredState());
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
    const next = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.maintenanceSetting.findUnique({
        where: { key: MAINTENANCE_SETTING_KEY },
      });
      const current = existing
        ? this.normalizeStoredSetting(existing)
        : this.defaultSetting();
      const setting = this.buildNextSetting(current, dto);

      await tx.maintenanceSetting.upsert({
        where: { key: MAINTENANCE_SETTING_KEY },
        create: {
          key: MAINTENANCE_SETTING_KEY,
          enabled: setting.mode !== MaintenanceMode.OFF,
          mode: setting.mode,
          message: setting.message,
          startsAt: setting.startsAt ? new Date(setting.startsAt) : null,
          endsAt: setting.endsAt ? new Date(setting.endsAt) : null,
          blockedScopes: setting.blockedScopes,
        },
        update: {
          enabled: setting.mode !== MaintenanceMode.OFF,
          mode: setting.mode,
          message: setting.message,
          startsAt: setting.startsAt ? new Date(setting.startsAt) : null,
          endsAt: setting.endsAt ? new Date(setting.endsAt) : null,
          blockedScopes: setting.blockedScopes,
        },
      });

      if (!this.sameSetting(current, setting)) {
        await tx.auditLog.create({
          data: {
            actorId,
            action: this.auditAction(current, setting),
            entityType: "maintenance_setting",
            entityId: MAINTENANCE_SETTING_KEY,
            metadata: {
              previousMode: current.mode,
              mode: setting.mode,
              hasMessage: Boolean(setting.message),
              startsAt: setting.startsAt,
              endsAt: setting.endsAt,
              blockedScopes: setting.blockedScopes,
            },
          },
        });
      }

      return setting;
    });

    this.setCache(next);
    return this.resolveEffectiveState(next);
  }

  invalidateCache() {
    this.cache = null;
  }

  resolveEffectiveState(
    configured: ConfiguredMaintenanceState,
    now = new Date(),
  ): MaintenanceStatus {
    const nowMs = now.getTime();
    const startMs = configured.startsAt
      ? new Date(configured.startsAt).getTime()
      : null;
    const endMs = configured.endsAt
      ? new Date(configured.endsAt).getTime()
      : null;

    let mode = configured.mode;
    let state: MaintenanceLifecycleState;
    let nextTransitionAt: string | null = null;

    if (configured.mode === MaintenanceMode.OFF) {
      mode = MaintenanceMode.OFF;
      state = "OFF";
    } else if (startMs !== null && nowMs < startMs) {
      mode = MaintenanceMode.OFF;
      state = "SCHEDULED_NOT_STARTED";
      nextTransitionAt = configured.startsAt;
    } else if (endMs !== null && nowMs >= endMs) {
      mode = MaintenanceMode.OFF;
      state = "SCHEDULE_EXPIRED";
    } else {
      state = `ACTIVE_${configured.mode}` as MaintenanceLifecycleState;
      nextTransitionAt = configured.endsAt;
    }

    return {
      enabled: mode === MaintenanceMode.HARD,
      active: mode !== MaintenanceMode.OFF,
      mode,
      configuredMode: configured.mode,
      state,
      message: configured.message,
      startsAt: configured.startsAt,
      endsAt: configured.endsAt,
      blockedScopes: configured.blockedScopes,
      nextTransitionAt,
    };
  }

  private async getConfiguredState() {
    if (this.cache && this.cache.expiresAt > Date.now()) {
      return this.cache.setting;
    }

    const stored = await this.prisma.maintenanceSetting.findUnique({
      where: { key: MAINTENANCE_SETTING_KEY },
    });
    const setting = stored
      ? this.normalizeStoredSetting(stored)
      : this.defaultSetting();
    this.setCache(setting);
    return setting;
  }

  private buildNextSetting(
    current: ConfiguredMaintenanceState,
    dto: UpdateMaintenanceDto,
  ): ConfiguredMaintenanceState {
    if (dto.mode === undefined && dto.enabled === undefined) {
      throw new BadRequestException(
        "Vui lòng chọn chế độ bảo trì.",
      );
    }

    if (
      dto.mode !== undefined &&
      dto.enabled !== undefined &&
      dto.enabled !== (dto.mode !== MaintenanceMode.OFF)
    ) {
      throw new BadRequestException("Trạng thái bật/tắt không khớp với chế độ bảo trì đã chọn.");
    }

    const mode =
      dto.mode ??
      (dto.enabled
        ? current.mode === MaintenanceMode.OFF
          ? MaintenanceMode.HARD
          : current.mode
        : MaintenanceMode.OFF);

    if (mode === MaintenanceMode.OFF) {
      return {
        mode,
        message:
          dto.message === undefined
            ? current.message
            : this.normalizeMessage(dto.message),
        startsAt: null,
        endsAt: null,
        blockedScopes: [],
      };
    }

    const startsAt =
      dto.startsAt === undefined
        ? current.startsAt
        : this.normalizeDate(dto.startsAt);
    const endsAt =
      dto.endsAt === undefined ? current.endsAt : this.normalizeDate(dto.endsAt);
    this.validateSchedule(startsAt, endsAt);

    const requestedScopes = dto.blockedScopes ?? current.blockedScopes;
    const blockedScopes =
      mode === MaintenanceMode.PARTIAL
        ? [...new Set(requestedScopes)]
        : [];
    if (mode === MaintenanceMode.PARTIAL && blockedScopes.length === 0) {
      throw new BadRequestException(
        "Bảo trì một phần cần chọn ít nhất một chức năng bị khóa.",
      );
    }

    return {
      mode,
      message:
        dto.message === undefined
          ? current.message
          : this.normalizeMessage(dto.message),
      startsAt,
      endsAt,
      blockedScopes,
    };
  }

  private defaultSetting(): ConfiguredMaintenanceState {
    return {
      mode: MaintenanceMode.OFF,
      message: null,
      startsAt: null,
      endsAt: null,
      blockedScopes: [],
    };
  }

  private normalizeStoredSetting(setting: {
    enabled: boolean;
    mode: MaintenanceMode;
    message: string | null;
    startsAt: Date | null;
    endsAt: Date | null;
    blockedScopes: Prisma.JsonValue | null;
  }): ConfiguredMaintenanceState {
    const mode = setting.enabled ? setting.mode : MaintenanceMode.OFF;
    const scopes = Array.isArray(setting.blockedScopes)
      ? setting.blockedScopes.filter(
          (scope): scope is MaintenanceScope =>
            typeof scope === "string" && VALID_SCOPES.has(scope as MaintenanceScope),
        )
      : [];

    if (mode === MaintenanceMode.PARTIAL && scopes.length === 0) {
      this.logger.error(
        JSON.stringify({
          event: "maintenance_invalid_stored_config",
          reason: "PARTIAL_WITHOUT_VALID_SCOPE",
        }),
      );
      return this.defaultSetting();
    }

    return {
      mode,
      message: setting.message,
      startsAt: setting.startsAt?.toISOString() ?? null,
      endsAt: setting.endsAt?.toISOString() ?? null,
      blockedScopes: mode === MaintenanceMode.PARTIAL ? scopes : [],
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

  private sameSetting(
    a: ConfiguredMaintenanceState,
    b: ConfiguredMaintenanceState,
  ) {
    return (
      a.mode === b.mode &&
      a.message === b.message &&
      a.startsAt === b.startsAt &&
      a.endsAt === b.endsAt &&
      a.blockedScopes.join("|") === b.blockedScopes.join("|")
    );
  }

  private auditAction(
    current: ConfiguredMaintenanceState,
    next: ConfiguredMaintenanceState,
  ) {
    if (next.mode === MaintenanceMode.OFF) {
      return current.startsAt && new Date(current.startsAt) > new Date()
        ? "admin.maintenance.cancelled"
        : "admin.maintenance.disabled";
    }
    if (next.startsAt && new Date(next.startsAt) > new Date()) {
      return "admin.maintenance.scheduled";
    }
    if (current.mode !== next.mode) return "admin.maintenance.mode_changed";
    return "admin.maintenance.updated";
  }

  private setCache(setting: ConfiguredMaintenanceState) {
    this.cache = {
      setting,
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
