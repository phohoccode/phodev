import type { DisputeReason, DisputeStatus } from "@/types/marketplace";

export const disputeStatusLabels: Record<DisputeStatus, string> = {
  open: "Đang mở",
  in_review: "Đang xem xét",
  resolved: "Đã xử lý",
  rejected: "Bị từ chối",
};

export const disputeReasonLabels: Record<DisputeReason, string> = {
  download_failed: "Tệp không tải được",
  wrong_description: "Tệp sai mô tả",
  severe_bug: "Mã nguồn có lỗi nghiêm trọng",
  different_preview: "Sản phẩm không giống bản xem trước",
  seller_no_support: "Người bán không hỗ trợ",
  other: "Lý do khác",
};
