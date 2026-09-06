import type { R2CleanupBucket, R2CleanupJobStatus } from "@/types/admin";

const STATUS_LABELS: Record<R2CleanupJobStatus, string> = {
  PENDING: "Đang chờ",
  PROCESSING: "Đang xử lý",
  SUCCEEDED: "Thành công",
  FAILED: "Thất bại",
  SKIPPED_REFERENCED: "Bỏ qua vì tệp đang được sử dụng",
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
  chat_image_recalled: "Ảnh chat đã được thu hồi",
  dispute_attachment_cleanup: "Dọn tệp đính kèm tranh chấp",
  test_cleanup: "Kiểm thử dọn dẹp",
};

export function getR2CleanupStatusLabel(status: R2CleanupJobStatus) {
  return STATUS_LABELS[status] ?? humanize(status);
}

export function getR2CleanupBucketLabel(bucket: R2CleanupBucket) {
  return BUCKET_LABELS[bucket] ?? humanize(bucket);
}

export function getR2CleanupReasonLabel(reason: string) {
  return REASON_LABELS[reason] ?? humanize(reason);
}

function humanize(value: string) {
  const normalized = value
    .trim()
    .replace(/[_-]+/g, " ")
    .toLocaleLowerCase("vi-VN");
  return normalized
    ? normalized.charAt(0).toLocaleUpperCase("vi-VN") + normalized.slice(1)
    : "Không xác định";
}
