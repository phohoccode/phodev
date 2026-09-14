import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { getAiConfig } from "../ai.config";
import { ProductsService } from "../../products/products.service";
import type { AiTool, AiToolResult } from "./ai-tool.types";
import {
  exactObject,
  nullableInteger,
  requiredText,
} from "./ai-tool.validation";

@Injectable()
export class SearchProductsTool implements AiTool {
  readonly name = "search_products" as const;
  private readonly logger = new Logger(SearchProductsTool.name);

  get definition() {
    const maximum = getAiConfig(this.config).maxSearchResults;
    return {
      type: "function" as const,
      name: this.name,
      description:
        "Dùng khi khách muốn tìm, khám phá hoặc xin gợi ý source code, template, project hay script đang bán công khai theo từ khóa.",
      strict: true,
      parameters: searchProductsParameters(maximum),
    };
  }

  constructor(
    private readonly products: ProductsService,
    private readonly config: ConfigService,
  ) {}

  async execute(input: unknown): Promise<AiToolResult> {
    const configuredMaximum = getAiConfig(this.config).maxSearchResults;
    const parsed = parseSearchProductsInput(input, configuredMaximum);
    if (!parsed.ok) {
      this.logger.warn(
        JSON.stringify({
          event: "messenger_ai_tool_validation_failed",
          toolName: this.name,
          argumentKeys: parsed.argumentKeys,
          issues: parsed.issues,
        }),
      );
      return invalidArguments();
    }

    const products = await this.products.searchPublicProducts(
      parsed.query,
      parsed.limit,
    );
    return {
      ok: true,
      data: {
        query: parsed.query,
        count: products.length,
        products: products.map((product) => ({
          ...product,
          publicUrl: this.productUrl(product.slug),
        })),
      },
    };
  }

  private productUrl(slug: string) {
    const origin = this.config.get<string>("FRONTEND_URL")?.trim();
    return origin ? `${origin.replace(/\/$/, "")}/products/${slug}` : null;
  }
}

function searchProductsParameters(maximum: number) {
  return {
    type: "object",
    properties: {
      query: { type: "string", description: "Tên hoặc từ khóa sản phẩm." },
      limit: {
        type: ["integer", "null"],
        minimum: 1,
        maximum,
        description: `Số kết quả từ 1 đến ${maximum}; null để dùng giới hạn mặc định.`,
      },
    },
    required: ["query", "limit"],
    additionalProperties: false,
  } as const;
}

function parseSearchProductsInput(
  input: unknown,
  maximum: number,
):
  | { ok: true; query: string; limit: number }
  | {
      ok: false;
      argumentKeys: string[];
      issues: Array<{ path: string; code: string }>;
    } {
  const value = exactObject(input, ["query", "limit"]);
  const inputRecord = isRecord(input) ? input : undefined;
  const argumentKeys = inputRecord
    ? Object.keys(inputRecord)
        .filter((key) => key === "query" || key === "limit")
        .sort()
    : [];
  const issues: Array<{ path: string; code: string }> = [];

  if (!inputRecord) {
    issues.push({ path: "$", code: "invalid_type" });
  } else if (!value) {
    issues.push({ path: "$", code: "unrecognized_keys" });
  }

  const query = requiredText(inputRecord?.query);
  if (!query) {
    issues.push({
      path: "query",
      code:
        typeof inputRecord?.query === "string"
          ? "invalid_string"
          : "invalid_type",
    });
  }

  const rawLimit = inputRecord?.limit;
  const limit = nullableInteger(rawLimit, 1, maximum);
  if (limit === undefined) {
    issues.push({
      path: "limit",
      code:
        typeof rawLimit === "number" && Number.isSafeInteger(rawLimit)
          ? "out_of_range"
          : "invalid_type",
    });
  }

  return value && query && limit !== undefined
    ? { ok: true, query, limit: limit ?? maximum }
    : { ok: false, argumentKeys, issues };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

@Injectable()
export class GetProductTool implements AiTool {
  readonly name = "get_product" as const;
  readonly definition = slugDefinition(
    this.name,
    "Dùng khi khách hỏi chi tiết, giá, mô tả hoặc người bán của một sản phẩm cụ thể đã xác định được slug công khai.",
  );

  constructor(
    private readonly products: ProductsService,
    private readonly config: ConfigService,
  ) {}

  async execute(input: unknown): Promise<AiToolResult> {
    const slug = parseSlug(input);
    if (!slug) return invalidArguments();
    const product = await this.products.findPublicProductBySlug(slug);
    if (!product) return notFound();
    const origin = this.config.get<string>("FRONTEND_URL")?.trim();
    return {
      ok: true,
      data: {
        ...product,
        description: truncate(product.description, 1_200),
        publicUrl: origin
          ? `${origin.replace(/\/$/, "")}/products/${product.slug}`
          : null,
      },
    };
  }
}

@Injectable()
export class CheckStockTool implements AiTool {
  readonly name = "check_stock" as const;
  readonly definition = slugDefinition(
    this.name,
    "Dùng khi khách hỏi một sản phẩm cụ thể còn khả dụng, có sẵn hoặc giao file được không và đã xác định được slug. Kiểm tra file phiên bản hiện hành; không trả số lượng vật lý.",
  );

  constructor(private readonly products: ProductsService) {}

  async execute(input: unknown): Promise<AiToolResult> {
    const slug = parseSlug(input);
    if (!slug) return invalidArguments();
    const product = await this.products.getPublicProductAvailability(slug);
    return product ? { ok: true, data: product } : notFound();
  }
}

function slugDefinition(
  name: "get_product" | "check_stock",
  description: string,
) {
  return {
    type: "function" as const,
    name,
    description,
    strict: true,
    parameters: {
      type: "object",
      properties: {
        slug: { type: "string", description: "Slug công khai của sản phẩm." },
      },
      required: ["slug"],
      additionalProperties: false,
    },
  };
}

function parseSlug(input: unknown) {
  const value = exactObject(input, ["slug"]);
  return value ? requiredText(value.slug, 160) : undefined;
}

function invalidArguments(): AiToolResult {
  return {
    ok: false,
    error: { code: "INVALID_ARGUMENT", message: "Tham số không hợp lệ." },
  };
}

function notFound(): AiToolResult {
  return {
    ok: false,
    error: { code: "NOT_FOUND", message: "Không tìm thấy dữ liệu công khai." },
  };
}

function truncate(value: string, maximum: number) {
  const characters = Array.from(value);
  return characters.length <= maximum
    ? value
    : `${characters.slice(0, maximum - 1).join("")}…`;
}
