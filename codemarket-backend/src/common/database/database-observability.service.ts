import { AsyncLocalStorage } from "node:async_hooks";
import { performance } from "node:perf_hooks";
import { Injectable, Logger, Optional } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { ShortTtlCacheAccess } from "../cache/short-ttl-single-flight.cache";

export type DatabaseErrorCategory =
  | "db_pool_timeout"
  | "db_transaction_timeout"
  | "db_transaction_not_found"
  | "db_server_connection_closed"
  | "db_deadlock_or_write_conflict"
  | "db_lock_wait_timeout"
  | "db_data_conversion_inconsistency"
  | "db_enum_conversion_error"
  | "db_unknown";

type CacheCounters = Record<ShortTtlCacheAccess, number>;

export type DatabaseRequestContext = {
  requestId: string;
  operation?: string;
  dbQueryCount: number;
  dbDurationMs: number;
  transactionCount: number;
  transactionDurationMs: number;
  transactions: DatabaseTransactionSummary[];
  slowOperations: Array<{ operation: string; durationMs: number }>;
  cache: Record<string, CacheCounters>;
  errors: Partial<Record<DatabaseErrorCategory, number>>;
};

export type DatabaseRequestSummary = {
  event: "db_request_summary";
  requestId: string;
  route: string;
  method: string;
  status: number;
  durationMs: number;
  operation: string | null;
  dbQueryCount: number | null;
  dbDurationMs: number | null;
  transactionCount: number;
  transactionDurationMs: number;
  transactions: DatabaseTransactionSummary[];
  slowRequest: boolean;
  slowOperationCount: number;
  slowOperations: Array<{ operation: string; durationMs: number }>;
  cache: Record<string, CacheCounters>;
  errors: Partial<Record<DatabaseErrorCategory, number>>;
};

type DatabaseTransactionSummary = {
  operation: string;
  durationMs: number;
  configuredMaxWaitMs: number | null;
  configuredTimeoutMs: number | null;
  result: "success" | "error";
  errorCategory: DatabaseErrorCategory | null;
};

@Injectable()
export class DatabaseObservabilityService {
  private readonly logger = new Logger(DatabaseObservabilityService.name);
  private readonly storage = new AsyncLocalStorage<DatabaseRequestContext>();
  private readonly enabled: boolean;
  private readonly slowRequestMs: number;
  private readonly slowOperationMs: number;

  constructor(@Optional() config?: ConfigService) {
    this.enabled = booleanValue(
      config?.get<string>("DB_OBSERVABILITY_ENABLED") ??
        process.env.DB_OBSERVABILITY_ENABLED,
      false,
    );
    this.slowRequestMs = integerValue(
      config?.get<string>("DB_SLOW_REQUEST_MS") ??
        process.env.DB_SLOW_REQUEST_MS,
      1_000,
      1,
      60_000,
    );
    this.slowOperationMs = integerValue(
      config?.get<string>("DB_SLOW_QUERY_MS") ?? process.env.DB_SLOW_QUERY_MS,
      250,
      1,
      60_000,
    );
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  createRequestContext(requestId: string): DatabaseRequestContext {
    return {
      requestId,
      dbQueryCount: 0,
      dbDurationMs: 0,
      transactionCount: 0,
      transactionDurationMs: 0,
      transactions: [],
      slowOperations: [],
      cache: {},
      errors: {},
    };
  }

  runWithRequest<T>(context: DatabaseRequestContext, callback: () => T): T {
    if (!this.enabled) return callback();
    return this.storage.run(context, callback);
  }

  setRequestOperation(operation: string): void {
    const context = this.storage.getStore();
    if (context) context.operation = safeLabel(operation);
  }

  currentRequestId(): string | undefined {
    return this.storage.getStore()?.requestId;
  }

  classifyError(error: unknown): DatabaseErrorCategory {
    return classifyDatabaseError(error);
  }

  conversionTelemetry(
    error: unknown,
    model: string,
    fields: Record<string, string>,
  ) {
    const errorCategory = classifyDatabaseError(error);
    if (
      errorCategory !== "db_data_conversion_inconsistency" &&
      errorCategory !== "db_enum_conversion_error"
    ) {
      return null;
    }
    const message =
      error && typeof error === "object" && "message" in error
        ? String(error.message).toLowerCase()
        : "";
    const field = Object.keys(fields).find((candidate) =>
      message.includes(candidate.toLowerCase()),
    );
    return {
      event: "db_data_conversion_error" as const,
      model: safeLabel(model),
      field: field ?? "unknown",
      expectedType: field ? fields[field] : "schema_defined_type",
      errorCategory,
    };
  }

  async measureOperation<T>(
    operation: string,
    callback: () => Promise<T>,
  ): Promise<T> {
    if (!this.enabled) return callback();
    const startedAt = performance.now();
    const context = this.storage.getStore();
    try {
      return await callback();
    } catch (error) {
      this.recordError(context, classifyDatabaseError(error));
      throw error;
    } finally {
      const durationMs = performance.now() - startedAt;
      if (context) {
        context.dbQueryCount += 1;
        context.dbDurationMs += durationMs;
        this.recordSlowOperation(context, operation, durationMs);
      }
    }
  }

  async measureTransaction<T>(
    operation: string,
    callback: () => Promise<T>,
    configuredTimeoutMs?: number,
    configuredMaxWaitMs?: number,
  ): Promise<T> {
    if (!this.enabled) return callback();
    const startedAt = performance.now();
    const context = this.storage.getStore();
    let category: DatabaseErrorCategory | undefined;
    try {
      return await callback();
    } catch (error) {
      category = classifyDatabaseError(error);
      this.recordError(context, category);
      throw error;
    } finally {
      const durationMs = performance.now() - startedAt;
      if (context) {
        context.transactionCount += 1;
        context.transactionDurationMs += durationMs;
        this.recordSlowOperation(context, operation, durationMs);
        if (context.transactions.length < 5) {
          context.transactions.push({
            operation: safeLabel(operation),
            durationMs: roundDuration(durationMs),
            configuredMaxWaitMs: configuredMaxWaitMs ?? null,
            configuredTimeoutMs: configuredTimeoutMs ?? null,
            result: category ? "error" : "success",
            errorCategory: category ?? null,
          });
        }
      }
      if (!context && (category || durationMs >= this.slowOperationMs)) {
        const payload = {
          event: "db_transaction_summary",
          operation: safeLabel(operation),
          durationMs: roundDuration(durationMs),
          configuredMaxWaitMs: configuredMaxWaitMs ?? null,
          configuredTimeoutMs: configuredTimeoutMs ?? null,
          result: category ? "error" : "success",
          errorCategory: category ?? null,
        };
        if (category) this.logger.error(JSON.stringify(payload));
        else this.logger.warn(JSON.stringify(payload));
      }
    }
  }

  recordCacheAccess(cacheName: string, access: ShortTtlCacheAccess): void {
    const context = this.storage.getStore();
    if (!context) return;
    const name = safeLabel(cacheName);
    const counters = context.cache[name] ?? emptyCacheCounters();
    counters[access] += 1;
    context.cache[name] = counters;
  }

  summarizeRequest(
    context: DatabaseRequestContext,
    input: {
      route: string;
      method: string;
      status: number;
      durationMs: number;
    },
  ): DatabaseRequestSummary | null {
    if (!this.enabled) return null;
    const operationMeasured = Boolean(context.operation);
    return {
      event: "db_request_summary",
      requestId: context.requestId,
      route: input.route,
      method: input.method,
      status: input.status,
      durationMs: roundDuration(input.durationMs),
      operation: context.operation ?? null,
      // Exact logical query coverage is currently enabled for named hot paths.
      dbQueryCount: operationMeasured ? context.dbQueryCount : null,
      dbDurationMs: operationMeasured
        ? roundDuration(context.dbDurationMs)
        : null,
      transactionCount: context.transactionCount,
      transactionDurationMs: roundDuration(context.transactionDurationMs),
      transactions: context.transactions,
      slowRequest: input.durationMs >= this.slowRequestMs,
      slowOperationCount: context.slowOperations.length,
      slowOperations: context.slowOperations,
      cache: context.cache,
      errors: context.errors,
    };
  }

  private recordSlowOperation(
    context: DatabaseRequestContext,
    operation: string,
    durationMs: number,
  ): void {
    if (
      durationMs < this.slowOperationMs ||
      context.slowOperations.length >= 5
    ) {
      return;
    }
    context.slowOperations.push({
      operation: safeLabel(operation),
      durationMs: roundDuration(durationMs),
    });
  }

  private recordError(
    context: DatabaseRequestContext | undefined,
    category: DatabaseErrorCategory,
  ): void {
    if (!context) return;
    context.errors[category] = (context.errors[category] ?? 0) + 1;
  }
}

function classifyDatabaseError(error: unknown): DatabaseErrorCategory {
  const record = error && typeof error === "object" ? error : {};
  const code = "code" in record ? String(record.code) : "";
  const meta =
    "meta" in record && record.meta && typeof record.meta === "object"
      ? record.meta
      : {};
  const driverCode = "code" in meta ? String(meta.code) : "";
  const message =
    "message" in record ? String(record.message).toLowerCase() : "";
  if (code === "P2024") return "db_pool_timeout";
  if (code === "P2028") {
    if (message.includes("transaction not found")) {
      return "db_transaction_not_found";
    }
    return "db_transaction_timeout";
  }
  if (code === "P2034" || driverCode === "1213") {
    return "db_deadlock_or_write_conflict";
  }
  if (driverCode === "1205") return "db_lock_wait_timeout";
  if (
    message.includes("server has closed the connection") ||
    message.includes("connection closed") ||
    message.includes("econnreset")
  ) {
    return "db_server_connection_closed";
  }
  if (
    message.includes("enum") &&
    (message.includes("invalid") ||
      message.includes("not found") ||
      message.includes("conversion"))
  ) {
    return "db_enum_conversion_error";
  }
  if (
    code === "P2023" ||
    message.includes("failed to convert") ||
    message.includes("inconsistent column data") ||
    message.includes("expected type")
  ) {
    return "db_data_conversion_inconsistency";
  }
  return "db_unknown";
}

function booleanValue(value: unknown, fallback: boolean): boolean {
  if (typeof value !== "string") return fallback;
  if (value.trim().toLowerCase() === "true") return true;
  if (value.trim().toLowerCase() === "false") return false;
  return fallback;
}

function integerValue(
  value: unknown,
  fallback: number,
  minimum: number,
  maximum: number,
): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(maximum, Math.max(minimum, Math.trunc(parsed)));
}

function safeLabel(value: string): string {
  return value.replace(/[^a-z0-9_.:-]/gi, "_").slice(0, 80);
}

function roundDuration(value: number): number {
  return Math.round(value * 100) / 100;
}

function emptyCacheCounters(): CacheCounters {
  return {
    hit: 0,
    miss: 0,
    expired: 0,
    single_flight_wait: 0,
  };
}
