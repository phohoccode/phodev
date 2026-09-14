import { Injectable, Logger, Optional } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { getKnowledgeConfig } from "../../knowledge/knowledge.config";
import {
  CheckStockTool,
  GetProductTool,
  SearchProductsTool,
} from "./product-tools";
import { GetRefundPolicyTool, GetWarrantyPolicyTool } from "./policy-tools";
import type { AiTool, AiToolContext, AiToolResult } from "./ai-tool.types";
import { toolError } from "./ai-tool.types";
import { SearchKnowledgeTool } from "./search-knowledge.tool";
import { getMessengerConfig } from "../../messenger/messenger.config";
import {
  GetMyOrdersTool,
  GetOrderStatusTool,
  GetPaymentStatusTool,
  GetRefundStatusTool,
  RequestAccountLinkTool,
  RequestHumanSupportTool,
} from "./messenger-private-tools";

@Injectable()
export class AiToolRegistry {
  private readonly logger = new Logger(AiToolRegistry.name);
  private readonly tools: ReadonlyMap<string, AiTool>;

  constructor(
    searchProducts: SearchProductsTool,
    getProduct: GetProductTool,
    checkStock: CheckStockTool,
    getWarrantyPolicy: GetWarrantyPolicyTool,
    getRefundPolicy: GetRefundPolicyTool,
    @Optional() searchKnowledge?: SearchKnowledgeTool,
    @Optional() private readonly config?: ConfigService,
    @Optional() requestAccountLink?: RequestAccountLinkTool,
    @Optional() getMyOrders?: GetMyOrdersTool,
    @Optional() getOrderStatus?: GetOrderStatusTool,
    @Optional() getPaymentStatus?: GetPaymentStatusTool,
    @Optional() getRefundStatus?: GetRefundStatusTool,
    @Optional() requestHumanSupport?: RequestHumanSupportTool,
  ) {
    const allowed: AiTool[] = [
      searchProducts,
      getProduct,
      checkStock,
      getWarrantyPolicy,
      getRefundPolicy,
      ...(searchKnowledge ? [searchKnowledge] : []),
      ...(requestAccountLink ? [requestAccountLink] : []),
      ...(getMyOrders ? [getMyOrders] : []),
      ...(getOrderStatus ? [getOrderStatus] : []),
      ...(getPaymentStatus ? [getPaymentStatus] : []),
      ...(getRefundStatus ? [getRefundStatus] : []),
      ...(requestHumanSupport ? [requestHumanSupport] : []),
    ];
    this.tools = new Map(allowed.map((tool) => [tool.name, tool]));
  }

  definitions(context?: AiToolContext) {
    return [...this.tools.values()]
      .filter((tool) => this.isEnabled(tool, context))
      .map((tool) => tool.definition);
  }

  has(name: string, context?: AiToolContext) {
    const tool = this.tools.get(name);
    return Boolean(tool && this.isEnabled(tool, context));
  }

  async execute(
    name: string,
    argumentsJson: string,
    context?: AiToolContext,
  ): Promise<AiToolResult> {
    const tool = this.tools.get(name);
    if (!tool || !this.isEnabled(tool, context)) {
      return toolError("UNKNOWN_TOOL", "Công cụ không được phép.");
    }

    let input: unknown;
    try {
      input = JSON.parse(argumentsJson) as unknown;
    } catch {
      this.logger.warn(
        JSON.stringify({
          event: "messenger_ai_tool_validation_failed",
          toolName: tool.name,
          argumentKeys: [],
          issues: [{ path: "$", code: "invalid_json" }],
        }),
      );
      return toolError("INVALID_ARGUMENT", "Tham số không phải JSON hợp lệ.");
    }
    return tool.execute(input, context);
  }

  private isEnabled(tool: AiTool, context?: AiToolContext) {
    if (
      tool.name === "search_knowledge" &&
      !Boolean(this.config && getKnowledgeConfig(this.config).enabled)
    ) {
      return false;
    }
    if (!tool.scope || tool.scope === "PUBLIC") return true;
    if (!this.config || !context) return false;
    const config = getMessengerConfig(this.config);
    if (tool.scope === "HANDOFF") return config.humanHandoffEnabled;
    if (tool.scope === "UNLINKED") {
      return (
        config.accountLinkingEnabled &&
        !context.linked &&
        context.canRequestAccountLink !== false
      );
    }
    return (
      config.privateToolsEnabled &&
      context.linked &&
      Boolean(context.linkedUserId)
    );
  }
}
