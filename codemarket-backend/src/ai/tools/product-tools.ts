import { Injectable } from "@nestjs/common";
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
  readonly definition = {
    type: "function" as const,
    name: this.name,
    description:
      "Dùng khi khách muốn tìm, khám phá hoặc xin gợi ý source code, template, project hay script đang bán công khai theo từ khóa.",
    strict: true,
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Tên hoặc từ khóa sản phẩm." },
        limit: {
          type: ["integer", "null"],
          description: "Số kết quả mong muốn; null để dùng giới hạn mặc định.",
        },
      },
      required: ["query", "limit"],
      additionalProperties: false,
    },
  };

  constructor(
    private readonly products: ProductsService,
    private readonly config: ConfigService,
  ) {}

  async execute(input: unknown): Promise<AiToolResult> {
    const value = exactObject(input, ["query", "limit"]);
    const query = requiredText(value?.query);
    const configuredMaximum = getAiConfig(this.config).maxSearchResults;
    const limit = nullableInteger(value?.limit, 1, configuredMaximum);
    if (!value || !query || limit === undefined) {
      return invalidArguments();
    }

    const products = await this.products.searchPublicProducts(
      query,
      limit ?? configuredMaximum,
    );
    return {
      ok: true,
      data: {
        query,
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
