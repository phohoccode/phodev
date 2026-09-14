import { Injectable } from "@nestjs/common";
import { MessengerHandoffReason, OrderStatus } from "@prisma/client";
import { MessengerConversationService } from "../../messenger/messenger-conversation.service";
import { MessengerHandoffService } from "../../messenger/messenger-handoff.service";
import { OrdersService } from "../../orders/orders.service";
import { PaymentsService } from "../../payments/payments.service";
import { RefundsService } from "../../refunds/refunds.service";
import type { AiTool, AiToolContext, AiToolResult } from "./ai-tool.types";
import { toolError } from "./ai-tool.types";
import {
  exactObject,
  nullableInteger,
  optionalText,
  requiredText,
} from "./ai-tool.validation";

@Injectable()
export class RequestAccountLinkTool implements AiTool {
  readonly name = "request_account_link" as const;
  readonly scope = "UNLINKED" as const;
  readonly definition = {
    type: "function" as const,
    name: this.name,
    description:
      "Dùng bắt buộc khi khách chưa liên kết tài khoản nhưng muốn xem đơn hàng, trạng thái thanh toán hoặc hoàn tiền riêng tư. Yêu cầu ứng dụng tạo liên kết đăng nhập an toàn; không tự tạo URL.",
    strict: true,
    parameters: {
      type: "object",
      properties: {},
      required: [],
      additionalProperties: false,
    },
  };

  async execute(input: unknown): Promise<AiToolResult> {
    return exactObject(input, [])
      ? { ok: true, data: { action: "REQUEST_ACCOUNT_LINK" } }
      : invalid();
  }
}

@Injectable()
export class RequestHumanSupportTool implements AiTool {
  readonly name = "request_human_support" as const;
  readonly scope = "HANDOFF" as const;
  readonly definition = {
    type: "function" as const,
    name: this.name,
    description:
      "Dùng khi khách yêu cầu gặp admin/nhân viên/người thật, hoặc vấn đề nhạy cảm, tranh chấp hay cần xử lý thủ công. Không dùng làm fallback cho câu hỏi mà nguồn hiện có trả lời được.",
    strict: true,
    parameters: {
      type: "object",
      properties: {
        reason: {
          type: "string",
          enum: Object.values(MessengerHandoffReason),
        },
        summary: {
          type: ["string", "null"],
          description:
            "Tóm tắt hỗ trợ ngắn, không chứa bí mật hoặc dữ liệu thô.",
        },
      },
      required: ["reason", "summary"],
      additionalProperties: false,
    },
  } satisfies AiTool["definition"];

  constructor(private readonly handoff: MessengerHandoffService) {}

  async execute(
    input: unknown,
    context?: AiToolContext,
  ): Promise<AiToolResult> {
    const value = exactObject(input, ["reason", "summary"]);
    const reason = optionalText(value?.reason, 50);
    const summary = optionalText(value?.summary, 1000);
    if (
      !value ||
      !reason ||
      summary === undefined ||
      !Object.values(MessengerHandoffReason).includes(
        reason as MessengerHandoffReason,
      ) ||
      !context?.conversationId
    ) {
      return invalid();
    }
    try {
      const result = await this.handoff.requestHumanHandoff(
        context.conversationId,
        {
          reason: reason as MessengerHandoffReason,
          ...(summary ? { summary } : {}),
        },
      );
      return {
        ok: true,
        data: {
          action: "REQUEST_HUMAN_SUPPORT",
          status: result.status,
          handoffVersion: result.handoffVersion,
        },
      };
    } catch {
      return toolError(
        "UNAVAILABLE",
        "Không thể chuyển hội thoại cho nhân viên lúc này.",
      );
    }
  }
}

@Injectable()
export class GetMyOrdersTool implements AiTool {
  readonly name = "get_my_orders" as const;
  readonly scope = "PRIVATE" as const;
  readonly definition = {
    type: "function" as const,
    name: this.name,
    description:
      "Dùng khi khách đã liên kết tài khoản và hỏi đơn gần nhất, danh sách đơn, lịch sử mua hoặc đã mua gì. Lấy tối đa 10 đơn thuộc đúng tài khoản server xác thực.",
    strict: true,
    parameters: {
      type: "object",
      properties: {
        limit: { type: ["integer", "null"], minimum: 1, maximum: 10 },
        status: {
          type: ["string", "null"],
          enum: [...Object.values(OrderStatus), null],
        },
      },
      required: ["limit", "status"],
      additionalProperties: false,
    },
  };

  constructor(
    private readonly orders: OrdersService,
    private readonly conversations: MessengerConversationService,
  ) {}

  async execute(
    input: unknown,
    context?: AiToolContext,
  ): Promise<AiToolResult> {
    const value = exactObject(input, ["limit", "status"]);
    const limit = nullableInteger(value?.limit, 1, 10);
    const status = optionalText(value?.status, 20);
    if (
      !value ||
      limit === undefined ||
      status === undefined ||
      (status !== null &&
        !Object.values(OrderStatus).includes(status as OrderStatus))
    ) {
      return invalid();
    }
    const userId = await linkedUser(this.conversations, context);
    if (!userId) return unavailableIdentity();
    const orders = await this.orders.findMessengerOrders(userId, {
      limit: limit ?? 5,
      ...(status ? { status: status as OrderStatus } : {}),
    });
    return { ok: true, data: { count: orders.length, orders } };
  }
}

abstract class IdentifierTool implements AiTool {
  abstract readonly name:
    | "get_order_status"
    | "get_payment_status"
    | "get_refund_status";
  readonly scope = "PRIVATE" as const;
  abstract readonly definition: AiTool["definition"];

  constructor(protected readonly conversations: MessengerConversationService) {}

  protected parse(input: unknown) {
    const value = exactObject(input, ["orderIdOrCode"]);
    return value ? requiredText(value.orderIdOrCode, 191) : undefined;
  }

  protected user(context?: AiToolContext) {
    return linkedUser(this.conversations, context);
  }

  abstract execute(
    input: unknown,
    context?: AiToolContext,
  ): Promise<AiToolResult>;
}

@Injectable()
export class GetOrderStatusTool extends IdentifierTool {
  readonly name = "get_order_status" as const;
  readonly definition = identifierDefinition(
    this.name,
    "Dùng khi khách đã liên kết hỏi trạng thái một đơn cụ thể và có mã đơn. Chỉ tra đơn thuộc tài khoản server xác thực.",
  );

  constructor(
    private readonly orders: OrdersService,
    conversations: MessengerConversationService,
  ) {
    super(conversations);
  }

  async execute(
    input: unknown,
    context?: AiToolContext,
  ): Promise<AiToolResult> {
    const identifier = this.parse(input);
    if (!identifier) return invalid();
    const userId = await this.user(context);
    if (!userId) return unavailableIdentity();
    const order = await this.orders.findMessengerOwnedOrder(userId, identifier);
    return order ? { ok: true, data: order } : notFound();
  }
}

@Injectable()
export class GetPaymentStatusTool extends IdentifierTool {
  readonly name = "get_payment_status" as const;
  readonly definition = identifierDefinition(
    this.name,
    "Dùng khi khách đã liên kết hỏi trạng thái thanh toán của một đơn cụ thể và có mã đơn. Chỉ tra đơn thuộc tài khoản server xác thực.",
  );

  constructor(
    private readonly payments: PaymentsService,
    conversations: MessengerConversationService,
  ) {
    super(conversations);
  }

  async execute(
    input: unknown,
    context?: AiToolContext,
  ): Promise<AiToolResult> {
    const identifier = this.parse(input);
    if (!identifier) return invalid();
    const userId = await this.user(context);
    if (!userId) return unavailableIdentity();
    const payment = await this.payments.getMessengerPaymentStatus(
      userId,
      identifier,
    );
    return payment ? { ok: true, data: payment } : notFound();
  }
}

@Injectable()
export class GetRefundStatusTool extends IdentifierTool {
  readonly name = "get_refund_status" as const;
  readonly definition = identifierDefinition(
    this.name,
    "Dùng khi khách đã liên kết hỏi trạng thái hoàn tiền cá nhân và có mã đơn hoặc mã yêu cầu. Chỉ tra dữ liệu thuộc tài khoản server xác thực.",
  );

  constructor(
    private readonly refunds: RefundsService,
    conversations: MessengerConversationService,
  ) {
    super(conversations);
  }

  async execute(
    input: unknown,
    context?: AiToolContext,
  ): Promise<AiToolResult> {
    const identifier = this.parse(input);
    if (!identifier) return invalid();
    const userId = await this.user(context);
    if (!userId) return unavailableIdentity();
    const refund = await this.refunds.getMessengerRefundStatus(
      userId,
      identifier,
    );
    return refund ? { ok: true, data: refund } : notFound();
  }
}

function identifierDefinition(name: string, description: string) {
  return {
    type: "function" as const,
    name,
    description,
    strict: true,
    parameters: {
      type: "object",
      properties: {
        orderIdOrCode: {
          type: "string",
          description: "Mã đơn hàng hoặc mã yêu cầu mà khách cung cấp.",
        },
      },
      required: ["orderIdOrCode"],
      additionalProperties: false,
    },
  };
}

async function linkedUser(
  conversations: MessengerConversationService,
  context?: AiToolContext,
) {
  if (!context?.linked || !context.linkedUserId) return undefined;
  const current = await conversations.getTrustedContext(context.conversationId);
  return current?.linkedUserId === context.linkedUserId
    ? current.linkedUserId
    : undefined;
}

function invalid(): AiToolResult {
  return toolError("INVALID_ARGUMENT", "Tham số không hợp lệ.");
}

function notFound(): AiToolResult {
  return toolError("NOT_FOUND", "Không tìm thấy dữ liệu phù hợp.");
}

function unavailableIdentity(): AiToolResult {
  return toolError("UNAVAILABLE", "Liên kết tài khoản không còn hiệu lực.");
}
