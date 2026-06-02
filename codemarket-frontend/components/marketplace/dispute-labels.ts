import type { DisputeReason, DisputeStatus } from "@/types/marketplace";

export const disputeStatusLabels: Record<DisputeStatus, string> = {
  open: "Đang mở",
  in_review: "Đang xem xét",
  resolved: "Đã xử lý",
  rejected: "Đã từ chối",
};

export const disputeReasonLabels: Record<DisputeReason, string> = {
  download_failed: "File không tải được",
  wrong_description: "File sai mô tả",
  severe_bug: "Source code lỗi nghiêm trọng",
  different_preview: "Sản phẩm không giống preview",
  seller_no_support: "Người bán không hỗ trợ",
  other: "Lý do khác",
};
