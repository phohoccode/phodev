import { Injectable, Logger } from "@nestjs/common";
import {
  Prisma,
  UserEmailDeliveryStatus,
  UserEmailDeliveryType,
  UserNotificationType,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationPreferenceService } from "./notification-preference.service";

const EMAIL_TYPES = new Set<UserNotificationType>([
  UserNotificationType.ORDER_PAID,
  UserNotificationType.ORDER_CANCELLED,
  UserNotificationType.REFUND_APPROVED,
  UserNotificationType.REFUND_REJECTED,
  UserNotificationType.REFUND_COMPLETED,
  UserNotificationType.DISPUTE_RESOLVED,
  UserNotificationType.NEW_SALE,
  UserNotificationType.SELLER_APPROVED,
  UserNotificationType.SELLER_REJECTED,
  UserNotificationType.SELLER_SUSPENDED,
  UserNotificationType.PRODUCT_REJECTED,
  UserNotificationType.PRODUCT_ADMIN_HIDDEN,
  UserNotificationType.DISPUTE_OPENED,
  UserNotificationType.PAYOUT_APPROVED,
  UserNotificationType.PAYOUT_REJECTED,
  UserNotificationType.PAYOUT_PAID,
  UserNotificationType.WALLET_ADJUSTED,
]);

@Injectable()
export class UserEmailDeliveryService {
  private readonly logger = new Logger(UserEmailDeliveryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly preferences: NotificationPreferenceService,
  ) {}

  async enqueueFromNotification(
    input: {
      userId: string;
      type: UserNotificationType;
      title: string;
      message: string;
      href?: string | null;
      entityType?: string | null;
      entityId?: string | null;
      dedupeKey?: string | null;
    },
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ) {
    if (!EMAIL_TYPES.has(input.type) || !input.dedupeKey)
      return { created: false };
    if (
      !(await this.preferences.isEmailEnabled(input.userId, input.type, client))
    )
      return { created: false, disabled: true };
    const idempotencyKey = `email:${input.dedupeKey}`.slice(0, 191);
    try {
      const delivery = await client.userEmailDelivery.create({
        data: {
          userId: input.userId,
          type: input.type as unknown as UserEmailDeliveryType,
          entityType: input.entityType ?? null,
          entityId: input.entityId ?? null,
          payload: {
            title: input.title,
            message: input.message,
            href: input.href ?? null,
          },
          idempotencyKey,
          status: UserEmailDeliveryStatus.PENDING,
        },
      });
      this.logger.log({
        event: "user_email_delivery_enqueued",
        deliveryId: delivery.id,
        type: input.type,
      });
      return { created: true, deliveryId: delivery.id };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        return { created: false, duplicate: true };
      }
      throw error;
    }
  }
}
