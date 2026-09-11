import { Injectable } from "@nestjs/common";
import {
  CheckStockTool,
  GetProductTool,
  SearchProductsTool,
} from "./product-tools";
import { GetRefundPolicyTool, GetWarrantyPolicyTool } from "./policy-tools";
import type { AiTool, AiToolResult } from "./ai-tool.types";
import { toolError } from "./ai-tool.types";

@Injectable()
export class AiToolRegistry {
  private readonly tools: ReadonlyMap<string, AiTool>;

  constructor(
    searchProducts: SearchProductsTool,
    getProduct: GetProductTool,
    checkStock: CheckStockTool,
    getWarrantyPolicy: GetWarrantyPolicyTool,
    getRefundPolicy: GetRefundPolicyTool,
  ) {
    const allowed: AiTool[] = [
      searchProducts,
      getProduct,
      checkStock,
      getWarrantyPolicy,
      getRefundPolicy,
    ];
    this.tools = new Map(allowed.map((tool) => [tool.name, tool]));
  }

  definitions() {
    return [...this.tools.values()].map((tool) => tool.definition);
  }

  has(name: string) {
    return this.tools.has(name);
  }

  async execute(name: string, argumentsJson: string): Promise<AiToolResult> {
    const tool = this.tools.get(name);
    if (!tool) return toolError("UNKNOWN_TOOL", "Công cụ không được phép.");

    let input: unknown;
    try {
      input = JSON.parse(argumentsJson) as unknown;
    } catch {
      return toolError("INVALID_ARGUMENT", "Tham số không phải JSON hợp lệ.");
    }
    return tool.execute(input);
  }
}
