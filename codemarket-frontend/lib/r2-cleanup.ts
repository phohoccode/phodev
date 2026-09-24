import type { R2CleanupBucket, R2CleanupJobStatus } from "@/types/admin";

const STATUS_LABELS: Record<R2CleanupJobStatus, string> = {
  PENDING: "Đang chờ kiểm tra",
  PROCESSING: "Đang xử lý",
  SUCCEEDED: "Đã xóa",
  FAILED: "Chưa xóa được",
  SKIPPED_REFERENCED: "Chưa xóa vì tệp còn được dùng",
};

const BUCKET_LABELS: Record<R2CleanupBucket, string> = {
  PUBLIC_IMAGES: "Ảnh công khai",
  PRIVATE_FILES: "Tệp riêng tư",
};

const REASON_LABELS: Record<string, string> = {
  explicit_orphan_cleanup_cli: "Dọn tệp mồ côi được xác nhận thủ công",
  product_image_deleted: "Ảnh sản phẩm đã bị xóa",
  product_source_replaced: "Tệp nguồn sản phẩm đã được thay thế",
  seller_avatar_replaced: "Ảnh đại diện người bán đã được thay thế",
  chat_image_recalled: "Ảnh tin nhắn đã được thu hồi",
  dispute_attachment_cleanup: "Dọn tệp đính kèm tranh chấp",
  test_cleanup: "Kiểm thử dọn dẹp",
};

export function getR2CleanupStatusLabel(status: R2CleanupJobStatus) {
  return STATUS_LABELS[status] ?? "Không xác định";
}

export function getR2CleanupBucketLabel(bucket: R2CleanupBucket) {
  return BUCKET_LABELS[bucket] ?? "Không xác định";
}

export function getR2CleanupReasonLabel(reason: string) {
  return REASON_LABELS[reason] ?? "Không xác định";
}
