export type UserNotification = {
  id: string;
  type: string;
  title: string;
  message: string;
  href: string | null;
  entityType: string | null;
  entityId: string | null;
  priority: string;
  readAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type NotificationPreferenceCategory =
  | "ORDERS_AND_PAYMENTS"
  | "REFUNDS_AND_DISPUTES"
  | "SELLER_SALES"
  | "SELLER_ACCOUNT"
  | "PRODUCT_MODERATION"
  | "PAYOUTS";

export type NotificationPreference = {
  category: NotificationPreferenceCategory;
  label: string;
  description: string;
  emailEnabled: boolean;
  emailCanDisable: boolean;
};

export type UserNotificationList = {
  items: UserNotification[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
};

export type UnreadCountResponse = { count: number };
