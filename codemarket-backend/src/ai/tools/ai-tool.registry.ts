import { Injectable, Optional } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { getKnowledgeConfig } from "../../knowledge/knowledge.config";
import {
  CheckStockTool,
  GetProductTool,
  SearchProductsTool,
} from "./product-tools";
import { GetRefundPolicyTool, GetWarrantyPolicyTool } from "./policy-tools";
import type { AiTool, AiToolResult } from "./ai-tool.types";
import { toolError } from "./ai-tool.types";
import { SearchKnowledgeTool } from "./search-knowledge.tool";

@Injectable()
export class AiToolRegistry {
  private readonly tools: ReadonlyMap<string, AiTool>;

  constructor(
    searchProducts: SearchProductsTool,
    getProduct: GetProductTool,
    checkStock: CheckStockTool,
    getWarrantyPolicy: GetWarrantyPolicyTool,
    getRefundPolicy: GetRefundPolicyTool,
    @Optional() searchKnowledge?: SearchKnowledgeTool,
    @Optional() private readonly config?: ConfigService,
  ) {
    const allowed: AiTool[] = [
      searchProducts,
      getProduct,
      checkStock,
      getWarrantyPolicy,
      getRefundPolicy,
      ...(searchKnowledge ? [searchKnowledge] : []),
    ];
    this.tools = new Map(allowed.map((tool) => [tool.name, tool]));
  }

  definitions() {
    return [...this.tools.values()]
      .filter((tool) => this.isEnabled(tool))
      .map((tool) => tool.definition);
  }

  has(name: string) {
    const tool = this.tools.get(name);
    return Boolean(tool && this.isEnabled(tool));
  }

  async execute(name: string, argumentsJson: string): Promise<AiToolResult> {
    const tool = this.tools.get(name);
    if (!tool || !this.isEnabled(tool)) {
      return toolError("UNKNOWN_TOOL", "Công cụ không được phép.");
    }

    let input: unknown;
    try {
      input = JSON.parse(argumentsJson) as unknown;
    } catch {
      return toolError("INVALID_ARGUMENT", "Tham số không phải JSON hợp lệ.");
    }
    return tool.execute(input);
  }

  private isEnabled(tool: AiTool) {
    return (
      tool.name !== "search_knowledge" ||
      Boolean(this.config && getKnowledgeConfig(this.config).enabled)
    );
  }
}
