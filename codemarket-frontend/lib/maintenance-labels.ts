import type { MaintenanceMode, MaintenanceScope } from "@/types/maintenance";

type MaintenanceModeMeta = {
  label: string;
  bannerLabel: string;
};

export const MAINTENANCE_MODE_META = {
  OFF: {
    label: "Hoạt động bình thường",
    bannerLabel: "Hệ thống đang hoạt động bình thường",
  },
  HARD: {
    label: "Bảo trì toàn hệ thống",
    bannerLabel: "Hệ thống đang bảo trì",
  },
  READ_ONLY: {
    label: "Chế độ chỉ đọc",
    bannerLabel: "Một số thao tác đang tạm thời không khả dụng",
  },
  PARTIAL: {
    label: "Bảo trì một phần",
    bannerLabel: "Một số chức năng đang được bảo trì",
  },
} satisfies Record<MaintenanceMode, MaintenanceModeMeta>;

export const MAINTENANCE_SCOPE_LABELS = {
  CHECKOUT: "Thanh toán",
  CHAT: "Tin nhắn",
  UPLOADS: "Tải tệp",
  SELLER_OPERATIONS: "Hoạt động người bán",
  REVIEWS_REPORTS: "Đánh giá và báo cáo",
  DOWNLOADS: "Tải xuống",
} satisfies Record<MaintenanceScope, string>;

export function getMaintenanceModeLabel(mode: unknown) {
  return isMaintenanceMode(mode)
    ? MAINTENANCE_MODE_META[mode].label
    : "Trạng thái không xác định";
}

export function getMaintenanceModeBannerLabel(mode: unknown) {
  return isMaintenanceMode(mode)
    ? MAINTENANCE_MODE_META[mode].bannerLabel
    : "Trạng thái hệ thống không xác định";
}

export function getMaintenanceScopeLabel(scope: unknown) {
  return isMaintenanceScope(scope)
    ? MAINTENANCE_SCOPE_LABELS[scope]
    : "Chức năng không xác định";
}

function isMaintenanceMode(value: unknown): value is MaintenanceMode {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(MAINTENANCE_MODE_META, value)
  );
}

function isMaintenanceScope(value: unknown): value is MaintenanceScope {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(MAINTENANCE_SCOPE_LABELS, value)
  );
}
