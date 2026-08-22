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
