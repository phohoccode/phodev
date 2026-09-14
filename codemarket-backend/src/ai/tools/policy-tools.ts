import { Injectable } from "@nestjs/common";
import { PublicPolicyService } from "../../policies/public-policy.service";
import type { PublicPolicyKind } from "../../policies/public-policy.types";
import type { AiTool, AiToolName, AiToolResult } from "./ai-tool.types";
import { exactObject, optionalText } from "./ai-tool.validation";

abstract class PolicyTool implements AiTool {
  abstract readonly name: AiToolName;
  abstract readonly kind: PublicPolicyKind;
  abstract readonly description: string;

  constructor(protected readonly policies: PublicPolicyService) {}

  get definition() {
    return {
      type: "function" as const,
      name: this.name,
      description: this.description,
      strict: true,
      parameters: {
        type: "object",
        properties: {
          query: {
            type: ["string", "null"],
            description:
              "Nội dung chính sách khách đang hỏi; null nếu hỏi chung.",
          },
        },
        required: ["query"],
        additionalProperties: false,
      },
    };
  }

  async execute(input: unknown): Promise<AiToolResult> {
    const value = exactObject(input, ["query"]);
    const query = optionalText(value?.query);
    if (!value || query === undefined) {
      return {
        ok: false,
        error: { code: "INVALID_ARGUMENT", message: "Tham số không hợp lệ." },
      };
    }
    return { ok: true, data: this.policies.getPolicy(this.kind, query ?? "") };
  }
}

@Injectable()
export class GetWarrantyPolicyTool extends PolicyTool {
  readonly name = "get_warranty_policy" as const;
  readonly kind = "warranty" as const;
  readonly description =
    "Dùng mỗi khi khách hỏi về bảo hành, source/code lỗi, phạm vi hoặc thời hạn hỗ trợ kỹ thuật, trách nhiệm người bán, hay hỗ trợ sau khi mua. Trả chính sách công khai hiện hành; không dùng cho trạng thái yêu cầu cá nhân.";
}

@Injectable()
export class GetRefundPolicyTool extends PolicyTool {
  readonly name = "get_refund_policy" as const;
  readonly kind = "refund" as const;
  readonly description =
    "Dùng mỗi khi khách hỏi quy định, điều kiện, trường hợp được hoặc bị từ chối, quy trình, thời gian hay khả năng hoàn tiền. Trả chính sách công khai hiện hành; không dùng để kiểm tra trạng thái hoàn tiền cá nhân.";
}
