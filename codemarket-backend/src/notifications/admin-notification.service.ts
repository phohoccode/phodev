import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AdminNotificationDeliveryStatus, Prisma } from "@prisma/client";
import { isEmail } from "class-validator";
import { MailService } from "../auth/mail.service";
import { PrismaService } from "../prisma/prisma.service";

const MAX_ERROR_LENGTH = 1000;
const MAX_METADATA_LENGTH = 16_000;

export type AdminNotificationInput = {
  eventType: string;
  entityId: string;
  idempotencyKey: string;
  subject: string;
  title: string;
  message: string;
  actionUrl?: string;
  actionLabel?: string;
  metadata?: Record<string, unknown>;
};

export type AdminNotificationResult =
  | { status: "SENT"; deliveryId: string }
  | {
      status: "DUPLICATE";
      deliveryId: string;
      deliveryStatus: AdminNotificationDeliveryStatus;
    }
  | {
      status: "SKIPPED";
      deliveryId: string;
      reason: "NO_RECIPIENT" | "INVALID_RECIPIENT" | "MAIL_NOT_CONFIGURED";
    }
  | { status: "FAILED"; deliveryId?: string; reason: string };

@Injectable()
export class AdminNotificationService {
  private readonly logger = new Logger(AdminNotificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly mailService: MailService,
  ) {}

  async disputeOpened(disputeId: string): Promise<AdminNotificationResult> {
    try {
      const dispute = await this.prisma.dispute.findUnique({
        where: { id: disputeId },
        select: {
          id: true,
          orderId: true,
          reason: true,
          description: true,
          createdAt: true,
          orderItem: {
            select: { id: true, productTitle: true },
          },
          product: { select: { id: true, title: true } },
          buyer: {
            select: { email: true, fullName: true, username: true },
          },
          seller: { select: { id: true, shopName: true } },
        },
      });

      if (!dispute) {
        return this.preparationFailed(
          "DISPUTE_OPENED",
          disputeId,
          "Dispute not found after creation.",
        );
      }

      return this.notify({
        eventType: "DISPUTE_OPENED",
        entityId: dispute.id,
        idempotencyKey: `admin:dispute-opened:${dispute.id}`,
        subject: "[PHODEV] Tranh chấp mới cần xử lý",
        title: "Tranh chấp mới",
        message: [
          "Loại sự kiện: Tranh chấp mới",
          `Dispute ID: ${dispute.id}`,
          `Order ID: ${dispute.orderId}`,
          `Order item: ${dispute.orderItem.id}`,
          `Sản phẩm: ${dispute.product.title || dispute.orderItem.productTitle}`,
          `Buyer: ${this.userLabel(dispute.buyer)}`,
          `Seller: ${dispute.seller.shopName}`,
          `Lý do: ${this.humanize(dispute.reason)}`,
          `Mô tả: ${this.truncate(dispute.description, 500)}`,
          `Thời gian tạo: ${this.formatTime(dispute.createdAt)}`,
        ].join("\n"),
        actionUrl: `/admin/disputes/${dispute.id}`,
        actionLabel: "Xem trong Admin",
        metadata: {
          priority: "HIGH",
          orderId: dispute.orderId,
          orderItemId: dispute.orderItem.id,
          productId: dispute.product.id,
        },
      });
    } catch (error) {
      return this.preparationFailed("DISPUTE_OPENED", disputeId, error);
    }
  }

  async payoutRequested(payoutId: string): Promise<AdminNotificationResult> {
    try {
      const payout = await this.prisma.payoutRequest.findUnique({
        where: { id: payoutId },
        select: {
          id: true,
          sellerId: true,
          amount: true,
          bankName: true,
          bankAccountName: true,
          status: true,
          requestedAt: true,
          seller: {
            select: {
              shopName: true,
              user: {
                select: { email: true, fullName: true, username: true },
              },
            },
          },
        },
      });

      if (!payout) {
        return this.preparationFailed(
          "PAYOUT_REQUESTED",
          payoutId,
          "Payout request not found after creation.",
        );
      }

      return this.notify({
        eventType: "PAYOUT_REQUESTED",
        entityId: payout.id,
        idempotencyKey: `admin:payout-requested:${payout.id}`,
        subject: "[PHODEV] Có yêu cầu rút tiền mới",
        title: "Yêu cầu rút tiền mới",
        message: [
          `Payout ID: ${payout.id}`,
          `Seller: ${payout.seller.shopName} (${this.userLabel(payout.seller.user)})`,
          `Số tiền: ${this.formatVnd(Number(payout.amount))}`,
          `Ngân hàng: ${payout.bankName}`,
          `Chủ tài khoản: ${payout.bankAccountName}`,
          `Trạng thái: ${this.humanize(payout.status)}`,
          `Thời gian tạo: ${this.formatTime(payout.requestedAt)}`,
        ].join("\n"),
        actionUrl: `/admin/payouts/${payout.id}`,
        actionLabel: "Xem trong Admin",
        metadata: {
          priority: "HIGH",
          sellerId: payout.sellerId,
          status: payout.status,
        },
      });
    } catch (error) {
      return this.preparationFailed("PAYOUT_REQUESTED", payoutId, error);
    }
  }

  async conversationReported(
    reportId: string,
  ): Promise<AdminNotificationResult> {
    try {
      const report = await this.prisma.conversationReport.findUnique({
        where: { id: reportId },
        select: {
          id: true,
          conversationId: true,
          reporterId: true,
          reason: true,
          createdAt: true,
          reporter: {
            select: {
              email: true,
              fullName: true,
              username: true,
              role: { select: { name: true } },
            },
          },
          conversation: {
            select: {
              buyer: {
                select: { email: true, fullName: true, username: true },
              },
              seller: {
                select: {
                  id: true,
                  shopName: true,
                  user: {
                    select: { email: true, fullName: true, username: true },
                  },
                },
              },
              product: { select: { id: true, title: true } },
            },
          },
        },
      });

      if (!report) {
        return this.preparationFailed(
          "CONVERSATION_REPORTED",
          reportId,
          "Conversation report not found after creation.",
        );
      }

      return this.notify({
        eventType: "CONVERSATION_REPORTED",
        entityId: report.id,
        idempotencyKey: `admin:conversation-reported:${report.id}`,
        subject: "[PHODEV] Cuộc trò chuyện mới bị báo cáo",
        title: "Báo cáo cuộc trò chuyện mới",
        message: [
          `Chat report ID: ${report.id}`,
          `Conversation ID: ${report.conversationId}`,
          `Reporter: ${this.userLabel(report.reporter)}`,
          `Vai trò reporter: ${this.humanize(report.reporter.role.name)}`,
          `Sản phẩm: ${report.conversation.product.title}`,
          `Buyer: ${this.userLabel(report.conversation.buyer)}`,
          `Seller: ${report.conversation.seller.shopName} (${this.userLabel(report.conversation.seller.user)})`,
          `Lý do: ${this.truncate(report.reason, 500)}`,
          `Thời gian tạo: ${this.formatTime(report.createdAt)}`,
        ].join("\n"),
        actionUrl: `/admin/chat-reports/${report.id}`,
        actionLabel: "Xem trong Admin",
        metadata: {
          priority: "HIGH",
          conversationId: report.conversationId,
          reporterId: report.reporterId,
          productId: report.conversation.product.id,
          sellerId: report.conversation.seller.id,
        },
      });
    } catch (error) {
      return this.preparationFailed("CONVERSATION_REPORTED", reportId, error);
    }
  }

  /**
   * Call only after the domain transaction has committed. This method owns its
   * delivery record and never propagates mail/configuration failures to callers.
   * A claimed key stays a duplicate after FAILED/SKIPPED; a future explicit retry
   * operation may transition that record back through PENDING.
   */
  async notify(
    input: AdminNotificationInput,
  ): Promise<AdminNotificationResult> {
    const inputError = this.validateInput(input);
    if (inputError) {
      this.logFailed(input, undefined, inputError);
      return { status: "FAILED", reason: inputError };
    }

    const recipient = this.configService
      .get<string>("ADMIN_NOTIFICATION_EMAIL")
      ?.trim();
    const metadata = this.safeMetadata(input.metadata);

    let delivery: {
      id: string;
      status: AdminNotificationDeliveryStatus;
    };

    try {
      delivery = await this.prisma.adminNotificationDelivery.create({
        data: {
          eventType: input.eventType.trim(),
          entityId: input.entityId.trim(),
          idempotencyKey: input.idempotencyKey.trim(),
          recipient: recipient || null,
          subject: input.subject.trim(),
          metadata,
        },
        select: { id: true, status: true },
      });
    } catch (error) {
      if (this.isUniqueConflict(error)) {
        return this.duplicateResult(input);
      }

      const reason = this.safeErrorMessage(error);
      this.logFailed(input, undefined, reason);
      return { status: "FAILED", reason };
    }

    if (!recipient) {
      return this.skip(
        delivery.id,
        input,
        "NO_RECIPIENT",
        "ADMIN_NOTIFICATION_EMAIL is not configured.",
        "admin_notification_skipped_no_recipient",
      );
    }

    if (!isEmail(recipient, { allow_display_name: false })) {
      return this.skip(
        delivery.id,
        input,
        "INVALID_RECIPIENT",
        "ADMIN_NOTIFICATION_EMAIL is invalid.",
        "admin_notification_skipped_invalid_recipient",
      );
    }

    if (!this.mailService.isConfigured()) {
      return this.skip(
        delivery.id,
        input,
        "MAIL_NOT_CONFIGURED",
        "SMTP is not configured.",
        "admin_notification_skipped_mail_not_configured",
      );
    }

    try {
      await this.prisma.adminNotificationDelivery.update({
        where: { id: delivery.id },
        data: { attempts: { increment: 1 } },
      });

      await this.mailService.sendNotificationEmail({
        to: recipient,
        subject: input.subject.trim(),
        heading: input.title.trim(),
        intro: "Có một sự kiện mới cần quản trị viên xem xét.",
        body: input.message,
        ctaUrl: this.safeActionUrl(input.actionUrl),
        ctaLabel: input.actionLabel?.trim() || undefined,
      });

      await this.prisma.adminNotificationDelivery.update({
        where: { id: delivery.id },
        data: {
          status: AdminNotificationDeliveryStatus.SENT,
          sentAt: new Date(),
          lastError: null,
        },
      });

      this.logger.log({
        event: "admin_notification_sent",
        deliveryId: delivery.id,
        eventType: input.eventType,
        entityId: input.entityId,
        status: AdminNotificationDeliveryStatus.SENT,
      });
      return { status: "SENT", deliveryId: delivery.id };
    } catch (error) {
      const reason = this.safeErrorMessage(error);

      try {
        await this.prisma.adminNotificationDelivery.update({
          where: { id: delivery.id },
          data: {
            status: AdminNotificationDeliveryStatus.FAILED,
            lastError: reason,
          },
        });
      } catch (trackingError) {
        this.logger.error({
          event: "admin_notification_tracking_failed",
          deliveryId: delivery.id,
          eventType: input.eventType,
          entityId: input.entityId,
          status: AdminNotificationDeliveryStatus.FAILED,
          reason: this.safeErrorMessage(trackingError),
        });
      }

      this.logFailed(input, delivery.id, reason);
      return { status: "FAILED", deliveryId: delivery.id, reason };
    }
  }

  private async duplicateResult(
    input: AdminNotificationInput,
  ): Promise<AdminNotificationResult> {
    try {
      const existing =
        await this.prisma.adminNotificationDelivery.findUniqueOrThrow({
          where: { idempotencyKey: input.idempotencyKey.trim() },
          select: { id: true, status: true },
        });

      this.logger.log({
        event: "admin_notification_duplicate",
        deliveryId: existing.id,
        eventType: input.eventType,
        entityId: input.entityId,
        status: existing.status,
      });
      return {
        status: "DUPLICATE",
        deliveryId: existing.id,
        deliveryStatus: existing.status,
      };
    } catch (error) {
      const reason = this.safeErrorMessage(error);
      this.logFailed(input, undefined, reason);
      return { status: "FAILED", reason };
    }
  }

  private async skip(
    deliveryId: string,
    input: AdminNotificationInput,
    reason: "NO_RECIPIENT" | "INVALID_RECIPIENT" | "MAIL_NOT_CONFIGURED",
    lastError: string,
    event: string,
  ): Promise<AdminNotificationResult> {
    try {
      await this.prisma.adminNotificationDelivery.update({
        where: { id: deliveryId },
        data: {
          status: AdminNotificationDeliveryStatus.SKIPPED,
          lastError,
        },
      });
    } catch (error) {
      const persistenceReason = this.safeErrorMessage(error);
      this.logFailed(input, deliveryId, persistenceReason);
      return {
        status: "FAILED",
        deliveryId,
        reason: persistenceReason,
      };
    }

    this.logger.warn({
      event,
      deliveryId,
      eventType: input.eventType,
      entityId: input.entityId,
      status: AdminNotificationDeliveryStatus.SKIPPED,
    });
    return { status: "SKIPPED", deliveryId, reason };
  }

  private validateInput(input: AdminNotificationInput) {
    if (!input?.idempotencyKey?.trim()) return "idempotencyKey is required.";
    if (input.idempotencyKey.trim().length > 191) {
      return "idempotencyKey must not exceed 191 characters.";
    }
    if (!input.eventType?.trim()) return "eventType is required.";
    if (input.eventType.trim().length > 100) {
      return "eventType must not exceed 100 characters.";
    }
    if (!input.entityId?.trim()) return "entityId is required.";
    if (input.entityId.trim().length > 191) {
      return "entityId must not exceed 191 characters.";
    }
    if (!input.subject?.trim()) return "subject is required.";
    if (input.subject.trim().length > 255) {
      return "subject must not exceed 255 characters.";
    }
    if (!input.title?.trim()) return "title is required.";
    if (!input.message?.trim()) return "message is required.";
    return null;
  }

  private isUniqueConflict(error: unknown) {
    return (
      (error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002") ||
      (typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002")
    );
  }

  private safeActionUrl(value?: string) {
    const candidate = value?.trim();
    if (!candidate) return undefined;

    try {
      const frontendUrl = (
        this.configService.get<string>("FRONTEND_URL") ||
        "http://localhost:3000"
      ).replace(/\/+$/, "");
      const baseUrl = new URL(frontendUrl);
      const actionUrl = new URL(candidate, `${frontendUrl}/`);
      if (
        !["http:", "https:"].includes(actionUrl.protocol) ||
        actionUrl.origin !== baseUrl.origin
      ) {
        return undefined;
      }
      return actionUrl.toString();
    } catch {
      return undefined;
    }
  }

  private safeMetadata(metadata?: Record<string, unknown>) {
    if (!metadata) return undefined;

    try {
      const serialized = JSON.stringify(metadata);
      if (serialized.length > MAX_METADATA_LENGTH) {
        return {
          omitted: "METADATA_TOO_LARGE",
        } satisfies Prisma.InputJsonObject;
      }
      return JSON.parse(serialized) as Prisma.InputJsonObject;
    } catch {
      return {
        omitted: "METADATA_NOT_SERIALIZABLE",
      } satisfies Prisma.InputJsonObject;
    }
  }

  private safeErrorMessage(error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return message
      .replace(/([a-z][a-z0-9+.-]*:\/\/[^:\s/]+:)[^@\s/]+@/gi, "$1[REDACTED]@")
      .replace(
        /(pass(?:word)?|secret|token|authorization)\s*[:=]\s*[^\s,;]+/gi,
        "$1=[REDACTED]",
      )
      .slice(0, MAX_ERROR_LENGTH);
  }

  private preparationFailed(
    eventType: string,
    entityId: string,
    error: unknown,
  ): AdminNotificationResult {
    const reason =
      typeof error === "string" ? error : this.safeErrorMessage(error);
    this.logFailed({ eventType, entityId }, undefined, reason);
    return { status: "FAILED", reason };
  }

  private userLabel(user: {
    email: string;
    fullName?: string | null;
    username?: string | null;
  }) {
    const name = user.fullName || user.username;
    return name ? `${name} (${user.email})` : user.email;
  }

  private truncate(value: string, maxLength: number) {
    const normalized = value.trim();
    return normalized.length <= maxLength
      ? normalized
      : `${normalized.slice(0, maxLength - 1)}…`;
  }

  private humanize(value: string) {
    return value.replace(/_/g, " ").toUpperCase();
  }

  private formatTime(value: Date) {
    return value.toISOString();
  }

  private formatVnd(amount: number) {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
      maximumFractionDigits: 0,
    }).format(amount);
  }

  private logFailed(
    input: Partial<AdminNotificationInput>,
    deliveryId: string | undefined,
    reason: string,
  ) {
    this.logger.error({
      event: "admin_notification_failed",
      deliveryId,
      eventType: input?.eventType,
      entityId: input?.entityId,
      status: AdminNotificationDeliveryStatus.FAILED,
      reason,
    });
  }
}
