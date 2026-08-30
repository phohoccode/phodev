import { BadRequestException, Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import {
  Prisma,
  UserNotificationPreferenceCategory,
  UserNotificationType,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import {
  NOTIFICATION_PREFERENCE_POLICIES,
  categoryForNotification,
  policyForCategory,
} from "./notification-preference-policy";

@Injectable()
export class NotificationPreferenceService {
  constructor(private readonly prisma: PrismaService) {}

  async getEffectivePreferences(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { sellerProfile: { select: { id: true } } },
    });
    const rows = await this.prisma.userNotificationPreference.findMany({
      where: { userId },
    });
    const byCategory = new Map(
      rows.map((row) => [row.category, row.emailEnabled]),
    );
    return {
      preferences: NOTIFICATION_PREFERENCE_POLICIES.filter((policy) =>
        policy.category.startsWith("SELLER_") ||
        policy.category ===
          UserNotificationPreferenceCategory.PRODUCT_MODERATION ||
        policy.category === UserNotificationPreferenceCategory.PAYOUTS
          ? Boolean(user?.sellerProfile)
          : true,
      ).map((policy) => ({
        category: policy.category,
        label: policy.label,
        description: policy.description,
        emailEnabled: policy.emailCanDisable
          ? (byCategory.get(policy.category) ?? policy.defaultEmailEnabled)
          : true,
        emailCanDisable: policy.emailCanDisable,
      })),
    };
  }

  async isEmailEnabled(
    userId: string,
    type: UserNotificationType,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ) {
    const category = categoryForNotification(type);
    if (!category) return false;
    const policy = policyForCategory(category);
    if (!policy.emailCanDisable) return true;
    const row = await client.userNotificationPreference.findUnique({
      where: { userId_category: { userId, category } },
    });
    return row?.emailEnabled ?? policy.defaultEmailEnabled;
  }

  async updatePreference(
    userId: string,
    category: UserNotificationPreferenceCategory,
    emailEnabled: boolean,
  ) {
    const policy = policyForCategory(category);
    if (!policy) throw new BadRequestException("Nhóm thông báo không hợp lệ.");
    if (!policy.emailCanDisable && !emailEnabled)
      throw new BadRequestException(
        "Không thể tắt email bắt buộc cho nhóm này.",
      );
    // Use MySQL's atomic upsert to avoid the P2002 race that Prisma's
    // read-then-create upsert can surface under concurrent requests.
    await this.prisma.$executeRaw`
      INSERT INTO user_notification_preferences
        (id, user_id, category, email_enabled, created_at, updated_at)
      VALUES
        (${randomUUID()}, ${userId}, ${category}, ${emailEnabled}, NOW(), NOW())
      ON DUPLICATE KEY UPDATE
        email_enabled = ${emailEnabled},
        updated_at = NOW()
    `;
    return this.getEffectivePreferences(userId);
  }
}
