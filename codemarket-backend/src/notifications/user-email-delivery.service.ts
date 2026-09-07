import { Injectable, Logger } from "@nestjs/common";
import {
  Prisma,
  UserEmailDeliveryStatus,
  UserEmailDeliveryType,
  UserNotificationType,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationPreferenceService } from "./notification-preference.service";
import {
  categoryForNotification,
  policyForCategory,
} from "./notification-preference-policy";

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
  UserNotificationType.PAYOUT_ISSUE_UPDATED,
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

  async enqueueFromNotifications(
    inputs: Array<{
      userId: string;
      type: UserNotificationType;
      title: string;
      message: string;
      href?: string | null;
      entityType?: string | null;
      entityId?: string | null;
      dedupeKey?: string | null;
    }>,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ) {
    const eligibleInputs = inputs.filter(
      (input) => EMAIL_TYPES.has(input.type) && Boolean(input.dedupeKey),
    );
    if (!eligibleInputs.length) return { created: 0 };

    const preferenceRows = await client.userNotificationPreference.findMany({
      where: {
        userId: {
          in: Array.from(new Set(eligibleInputs.map((input) => input.userId))),
        },
        category: {
          in: Array.from(
            new Set(
              eligibleInputs
                .map((input) => categoryForNotification(input.type))
                .filter((category): category is NonNullable<typeof category> =>
                  Boolean(category),
                ),
            ),
          ),
        },
      },
      select: { userId: true, category: true, emailEnabled: true },
    });
    const preferenceByKey = new Map(
      preferenceRows.map((row) => [
        `${row.userId}:${row.category}`,
        row.emailEnabled,
      ]),
    );
    const rows: Prisma.UserEmailDeliveryCreateManyInput[] = [];
    for (const input of eligibleInputs) {
      const category = categoryForNotification(input.type);
      const policy = category ? policyForCategory(category) : undefined;
      const emailEnabled = category
        ? policy && !policy.emailCanDisable
          ? true
          : (preferenceByKey.get(`${input.userId}:${category}`) ??
            policy?.defaultEmailEnabled ??
            false)
        : false;
      if (!emailEnabled) continue;
      rows.push({
        userId: input.userId,
        type: input.type as unknown as UserEmailDeliveryType,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
        payload: {
          title: input.title,
          message: input.message,
          href: input.href ?? null,
        },
        idempotencyKey: `email:${input.dedupeKey}`.slice(0, 191),
        status: UserEmailDeliveryStatus.PENDING,
      });
    }
    if (!rows.length) return { created: 0 };
    const result = await client.userEmailDelivery.createMany({
      data: rows,
      skipDuplicates: true,
    });
    return { created: result.count };
  }
}
