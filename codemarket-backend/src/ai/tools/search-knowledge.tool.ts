import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { getKnowledgeConfig } from "../../knowledge/knowledge.config";
import { KnowledgeService } from "../../knowledge/knowledge.service";
import {
  KNOWLEDGE_CATEGORIES,
  type KnowledgeCategory,
} from "../../knowledge/knowledge.types";
import type { AiTool, AiToolResult } from "./ai-tool.types";
import {
  exactObject,
  nullableInteger,
  optionalText,
  requiredText,
} from "./ai-tool.validation";

@Injectable()
export class SearchKnowledgeTool implements AiTool {
  private readonly logger = new Logger(SearchKnowledgeTool.name);
  readonly name = "search_knowledge" as const;
  readonly definition = {
    type: "function" as const,
    name: this.name,
    description:
      "Dùng khi khách hỏi cách mua, cách thanh toán/chuyển khoản, tải sản phẩm, tài khoản, FAQ hoặc hướng dẫn công khai. Có thể là nguồn dự phòng cho policy nếu canonical policy lỗi; không dùng cho giá/tồn kho live hoặc trạng thái riêng tư.",
    strict: true,
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Câu hỏi hoặc chủ đề cần tra cứu.",
        },
        category: {
          type: ["string", "null"],
          enum: [...KNOWLEDGE_CATEGORIES, null],
          description:
            "Nhóm nội dung cần giới hạn; null để tìm trong toàn bộ corpus.",
        },
        limit: {
          type: ["integer", "null"],
          description:
            "Số đoạn phù hợp mong muốn; null để dùng giới hạn mặc định.",
        },
      },
      required: ["query", "category", "limit"],
      additionalProperties: false,
    },
  };

  constructor(
    private readonly knowledge: KnowledgeService,
    private readonly config: ConfigService,
  ) {}

  async execute(input: unknown): Promise<AiToolResult> {
    const value = exactObject(input, ["query", "category", "limit"]);
    const query = requiredText(value?.query, 300);
    const category = optionalText(value?.category, 40);
    const maximum = getKnowledgeConfig(this.config).maxResults;
    const limit = nullableInteger(value?.limit, 1, maximum);
    if (
      !value ||
      !query ||
      category === undefined ||
      (category !== null && !isCategory(category)) ||
      limit === undefined
    ) {
      return invalidArguments();
    }

    const startedAt = Date.now();
    const result = await this.knowledge.searchKnowledge({
      query,
      ...(category ? { categories: [category] } : {}),
      ...(limit ? { limit } : {}),
    });
    this.logger.log(
      JSON.stringify({
        event: "messenger_ai_knowledge_searched",
        category,
        durationMs: Date.now() - startedAt,
        resultCount: result.count,
        topScore: result.matches[0]?.score ?? null,
        documentIds: result.documentIds,
        contextChars: result.contextChars,
        available: result.available,
      }),
    );

    if (!result.available) {
      return {
        ok: false,
        error: {
          code: "UNAVAILABLE",
          message: "Kho kiến thức công khai hiện không khả dụng.",
        },
      };
    }

    return {
      ok: true,
      data: {
        queryMatched: result.queryMatched,
        count: result.count,
        contextChars: result.contextChars,
        documentIds: result.documentIds,
        matches: result.matches.map((match) => ({
          chunkId: match.id,
          documentId: match.documentId,
          title: match.title,
          category: match.category,
          section: match.section,
          text: match.text,
          source: match.source,
          score: match.score,
          ...(match.version ? { version: match.version } : {}),
          ...(match.publicPath
            ? { publicUrl: this.publicUrl(match.publicPath) }
            : {}),
        })),
      },
    };
  }

  private publicUrl(path: string) {
    const origin = this.config.get<string>("FRONTEND_URL")?.trim();
    return origin ? `${origin.replace(/\/$/, "")}${path}` : path;
  }
}

function isCategory(value: string): value is KnowledgeCategory {
  return KNOWLEDGE_CATEGORIES.includes(value as KnowledgeCategory);
}

function invalidArguments(): AiToolResult {
  return {
    ok: false,
    error: { code: "INVALID_ARGUMENT", message: "Tham số không hợp lệ." },
  };
}
