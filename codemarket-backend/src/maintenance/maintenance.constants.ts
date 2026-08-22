export const MAINTENANCE_SETTING_KEY = "global";
export const MAINTENANCE_MODE_CODE = "MAINTENANCE_MODE";
export const DEFAULT_MAINTENANCE_MESSAGE =
  "Hệ thống đang bảo trì. Vui lòng thử lại sau.";
export const DEFAULT_MAINTENANCE_CACHE_TTL_MS = 3000;

export const DEFAULT_READ_ONLY_MESSAGE =
  "Hệ thống đang ở chế độ chỉ đọc. Thao tác này tạm thời chưa khả dụng.";

export const DEFAULT_SCOPE_MESSAGES = {
  CHECKOUT: "Thanh toán đang tạm thời bảo trì. Vui lòng thử lại sau.",
  CHAT: "Tính năng trò chuyện đang tạm thời bảo trì.",
  UPLOADS: "Tính năng tải tệp lên đang tạm thời bảo trì.",
  SELLER_OPERATIONS: "Các thao tác dành cho người bán đang tạm thời bảo trì.",
  REVIEWS_REPORTS: "Tính năng đánh giá và báo cáo đang tạm thời bảo trì.",
  DOWNLOADS: "Tính năng tải xuống đang tạm thời bảo trì.",
} as const;
