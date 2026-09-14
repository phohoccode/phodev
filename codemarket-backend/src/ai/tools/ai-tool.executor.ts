import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { MaintenanceService } from "../../maintenance/maintenance.service";
import { getAiConfig } from "../ai.config";
import { AiToolRegistry } from "./ai-tool.registry";
import type {
  AiToolCall,
  AiToolContext,
  AiToolExecution,
} from "./ai-tool.types";
import { toolError } from "./ai-tool.types";

@Injectable()
export class AiToolExecutor {
  private readonly logger = new Logger(AiToolExecutor.name);

  constructor(
    private readonly registry: AiToolRegistry,
    private readonly maintenance: MaintenanceService,
    private readonly config: ConfigService,
  ) {}

  definitions(context?: AiToolContext) {
    return this.registry.definitions(context);
  }

  async execute(
    call: AiToolCall,
    remainingMs?: number,
    context?: AiToolContext,
  ): Promise<AiToolExecution> {
    const startedAt = Date.now();
    let result;
    if (!this.registry.has(call.name, context)) {
      result = toolError("UNKNOWN_TOOL", "Công cụ không được phép.");
    } else {
      result = await this.executeAllowed(call, remainingMs, context);
    }

    let output = JSON.stringify(result);
    const maximum = getAiConfig(this.config).maxToolResultChars;
    if (Array.from(output).length > maximum) {
      result = toolError("RESULT_TOO_LARGE", "Kết quả công cụ vượt giới hạn.");
      output = JSON.stringify(result);
    }

    this.logger.log(
      JSON.stringify({
        event: "messenger_ai_tool_called",
        toolName: this.registry.has(call.name, context) ? call.name : "unknown",
        durationMs: Date.now() - startedAt,
        status: result.ok ? "SUCCESS" : "ERROR",
        timeout: !result.ok && result.error.code === "TIMEOUT",
        resultSize: Array.from(output).length,
        ...(!result.ok ? { errorCode: result.error.code } : {}),
        ...(result.ok ? { resultCount: resultCount(result.data) } : {}),
      }),
    );
    return { result, output };
  }

  private async executeAllowed(
    call: AiToolCall,
    remainingMs?: number,
    context?: AiToolContext,
  ) {
    if (call.name === "request_human_support") {
      return this.executeWithMaintenance(call, context);
    }
    const configured = getAiConfig(this.config).toolTimeoutMs;
    const timeoutMs = Math.max(
      1,
      Math.min(configured, remainingMs ?? configured),
    );
    try {
      return await withTimeout(
        this.executeWithMaintenance(call, context),
        timeoutMs,
      );
    } catch (error) {
      return error instanceof ToolTimeoutError
        ? toolError("TIMEOUT", "Công cụ phản hồi quá thời gian cho phép.")
        : toolError("INTERNAL_ERROR", "Không thể lấy dữ liệu lúc này.");
    }
  }

  private async executeWithMaintenance(
    call: AiToolCall,
    context?: AiToolContext,
  ) {
    const status = await this.maintenance.getStatus();
    if (status.mode === "HARD" && call.name !== "request_human_support") {
      return toolError("UNAVAILABLE", "Dữ liệu tạm thời không khả dụng.");
    }
    return this.registry.execute(call.name, call.arguments, context);
  }
}

class ToolTimeoutError extends Error {}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new ToolTimeoutError()), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function resultCount(data: unknown) {
  if (!data || typeof data !== "object" || !("count" in data)) return undefined;
  return typeof data.count === "number" ? data.count : undefined;
}
