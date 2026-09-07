import {
  UserNotificationPreferenceCategory,
  UserNotificationType,
} from "@prisma/client";

export type PreferencePolicy = {
  category: UserNotificationPreferenceCategory;
  label: string;
  description: string;
  defaultEmailEnabled: boolean;
  emailCanDisable: boolean;
};

export const NOTIFICATION_PREFERENCE_POLICIES: PreferencePolicy[] = [
  {
    category: UserNotificationPreferenceCategory.ORDERS_AND_PAYMENTS,
    label: "Đơn hàng & thanh toán",
    description: "Cập nhật quan trọng về đơn hàng và thanh toán.",
    defaultEmailEnabled: true,
    emailCanDisable: false,
  },
  {
    category: UserNotificationPreferenceCategory.REFUNDS_AND_DISPUTES,
    label: "Hoàn tiền & tranh chấp",
    description: "Thông báo về hoàn tiền và kết quả tranh chấp.",
    defaultEmailEnabled: true,
    emailCanDisable: false,
  },
  {
    category: UserNotificationPreferenceCategory.SELLER_SALES,
    label: "Đơn bán hàng",
    description: "Nhận email khi có đơn hàng mới.",
    defaultEmailEnabled: true,
    emailCanDisable: true,
  },
  {
    category: UserNotificationPreferenceCategory.SELLER_ACCOUNT,
    label: "Tài khoản người bán",
    description: "Thay đổi quan trọng về trạng thái tài khoản người bán.",
    defaultEmailEnabled: true,
    emailCanDisable: false,
  },
  {
    category: UserNotificationPreferenceCategory.PRODUCT_MODERATION,
    label: "Kiểm duyệt sản phẩm",
    description: "Cập nhật về kết quả kiểm duyệt sản phẩm.",
    defaultEmailEnabled: true,
    emailCanDisable: true,
  },
  {
    category: UserNotificationPreferenceCategory.PAYOUTS,
    label: "Rút tiền",
    description: "Cập nhật về yêu cầu rút tiền.",
    defaultEmailEnabled: true,
    emailCanDisable: false,
  },
];

const EVENT_CATEGORY: Partial<
  Record<UserNotificationType, UserNotificationPreferenceCategory>
> = {
  ORDER_PAID: "ORDERS_AND_PAYMENTS" as UserNotificationPreferenceCategory,
  ORDER_CANCELLED: "ORDERS_AND_PAYMENTS" as UserNotificationPreferenceCategory,
  REFUND_APPROVED: "REFUNDS_AND_DISPUTES" as UserNotificationPreferenceCategory,
  REFUND_REJECTED: "REFUNDS_AND_DISPUTES" as UserNotificationPreferenceCategory,
  REFUND_COMPLETED:
    "REFUNDS_AND_DISPUTES" as UserNotificationPreferenceCategory,
  DISPUTE_RESOLVED:
    "REFUNDS_AND_DISPUTES" as UserNotificationPreferenceCategory,
  NEW_SALE: "SELLER_SALES" as UserNotificationPreferenceCategory,
  SELLER_APPROVED: "SELLER_ACCOUNT" as UserNotificationPreferenceCategory,
  SELLER_REJECTED: "SELLER_ACCOUNT" as UserNotificationPreferenceCategory,
  SELLER_SUSPENDED: "SELLER_ACCOUNT" as UserNotificationPreferenceCategory,
  PRODUCT_REJECTED: "PRODUCT_MODERATION" as UserNotificationPreferenceCategory,
  PRODUCT_ADMIN_HIDDEN:
    "PRODUCT_MODERATION" as UserNotificationPreferenceCategory,
  DISPUTE_OPENED: "REFUNDS_AND_DISPUTES" as UserNotificationPreferenceCategory,
  PAYOUT_APPROVED: "PAYOUTS" as UserNotificationPreferenceCategory,
  PAYOUT_REJECTED: "PAYOUTS" as UserNotificationPreferenceCategory,
  PAYOUT_PAID: "PAYOUTS" as UserNotificationPreferenceCategory,
  PAYOUT_ISSUE_UPDATED: "PAYOUTS" as UserNotificationPreferenceCategory,
  WALLET_ADJUSTED: "PAYOUTS" as UserNotificationPreferenceCategory,
};

export function categoryForNotification(type: UserNotificationType) {
  return EVENT_CATEGORY[type];
}
export function policyForCategory(
  category: UserNotificationPreferenceCategory,
) {
  return NOTIFICATION_PREFERENCE_POLICIES.find(
    (item) => item.category === category,
  )!;
}
