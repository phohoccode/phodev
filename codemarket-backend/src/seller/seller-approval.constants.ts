import { SellerStatus } from "@prisma/client";

export const SELLER_APPROVAL_MESSAGES: Record<SellerStatus, string> = {
  [SellerStatus.pending]:
    "Hồ sơ người bán của bạn đang chờ Quản trị viên xét duyệt.",
  [SellerStatus.approved]: "Hồ sơ người bán đã được chấp thuận.",
  [SellerStatus.rejected]: "Hồ sơ người bán của bạn chưa được chấp thuận.",
  [SellerStatus.suspended]:
    "Tài khoản người bán của bạn đang tạm ngưng hoạt động.",
};

export const SELLER_PROFILE_REQUIRED_MESSAGE = "Bạn chưa có hồ sơ người bán.";
