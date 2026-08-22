import {
  ConversationReportStatus,
  DisputeStatus,
  ProductReportStatus,
} from "@prisma/client";

export const ACTIONABLE_DISPUTE_STATUSES = [
  DisputeStatus.open,
  DisputeStatus.in_review,
] as const;

export const ACTIONABLE_PRODUCT_REPORT_STATUSES = [
  ProductReportStatus.pending,
  ProductReportStatus.reviewing,
] as const;

export const ACTIONABLE_CHAT_REPORT_STATUSES = [
  ConversationReportStatus.OPEN,
  ConversationReportStatus.PROCESSING,
] as const;
