import { useCallback, useRef } from "react";
import { useSnackbar } from "zmp-ui";
import type { SnackbarOptions } from "zmp-ui/snackbar-provider";

type AppSnackbarType = "success" | "error" | "info" | "warning" | "loading";

export type AppSnackbarOptions = Omit<SnackbarOptions, "text" | "type"> & {
  dedupeKey?: string;
  dedupeWindowMs?: number;
};

const DEFAULT_DEDUPE_WINDOW_MS = 1500;
const DEFAULT_DURATIONS: Record<AppSnackbarType, number> = {
  success: 2200,
  error: 4200,
  info: 3000,
  warning: 3600,
  loading: 60_000,
};

const recentMessages = new Map<string, number>();

export const SNACKBAR_MESSAGES = {
  cartAdded: "Đã thêm sản phẩm vào giỏ hàng.",
  cartAddError: "Không thể thêm sản phẩm vào giỏ hàng. Vui lòng thử lại.",
  cartItemRemoved: "Đã xóa sản phẩm khỏi giỏ hàng.",
  cartRemoveError: "Không thể xóa sản phẩm khỏi giỏ hàng. Vui lòng thử lại.",
  cartCleared: "Đã xóa toàn bộ giỏ hàng.",
  cartClearError: "Không thể xóa giỏ hàng. Vui lòng thử lại.",
  couponApplied: "Đã áp dụng mã giảm giá.",
  couponRemoved: "Đã bỏ mã giảm giá.",
  couponApplyError: "Không thể kiểm tra mã giảm giá. Vui lòng thử lại.",
  couponRemoveError: "Không thể bỏ mã giảm giá. Vui lòng thử lại.",
  paymentCreateError: "Không thể tạo phiên thanh toán. Vui lòng thử lại.",
  paymentOpenError: "Không thể mở trang thanh toán. Vui lòng thử lại.",
  paymentStatusError:
    "Không thể kiểm tra trạng thái thanh toán. Vui lòng thử lại.",
  paymentPending:
    "Chưa ghi nhận thanh toán. Vui lòng kiểm tra lại sau ít phút.",
  paymentProcessing: "Thanh toán đang được xác nhận.",
  paymentCopied: "Đã sao chép thông tin chuyển khoản.",
  paymentCopyError: "Không thể sao chép thông tin. Vui lòng thử lại.",
  paymentCancelled: "Đã hủy thanh toán.",
  reviewSubmitted: "Đã gửi đánh giá.",
  reviewSubmitError: "Không thể gửi đánh giá. Vui lòng thử lại.",
  refundSubmitted: "Đã gửi yêu cầu hoàn tiền.",
  disputeSubmitted: "Đã tạo tranh chấp. Bộ phận hỗ trợ sẽ xem xét sớm.",
  downloadPreparing: "Đang chuẩn bị tệp...",
  downloadReady: "Tệp đã sẵn sàng.",
  downloadError: "Không thể tải tệp. Vui lòng thử lại.",
  attachmentReady: "Tệp đã sẵn sàng.",
  attachmentError: "Không thể mở tệp đính kèm. Vui lòng thử lại.",
  sessionExpired: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
} as const;

function pruneRecentMessages(now: number): void {
  recentMessages.forEach((timestamp, key) => {
    if (now - timestamp > 60_000) recentMessages.delete(key);
  });
}

export function useAppSnackbar() {
  const { openSnackbar, closeSnackbar } = useSnackbar();
  const openSnackbarRef = useRef(openSnackbar);
  const closeSnackbarRef = useRef(closeSnackbar);
  openSnackbarRef.current = openSnackbar;
  closeSnackbarRef.current = closeSnackbar;

  const show = useCallback(
    (type: AppSnackbarType, text: string, options: AppSnackbarOptions = {}) => {
      const now = Date.now();
      const dedupeKey = options.dedupeKey ?? `${type}:${text}`;
      const dedupeWindowMs = options.dedupeWindowMs ?? DEFAULT_DEDUPE_WINDOW_MS;
      pruneRecentMessages(now);
      const lastShownAt = recentMessages.get(dedupeKey);
      if (lastShownAt !== undefined && now - lastShownAt < dedupeWindowMs)
        return;
      recentMessages.set(dedupeKey, now);

      const {
        dedupeKey: _dedupeKey,
        dedupeWindowMs: _dedupeWindowMs,
        duration,
        ...snackbarOptions
      } = options;
      openSnackbarRef.current({
        ...snackbarOptions,
        type,
        text,
        duration: duration ?? DEFAULT_DURATIONS[type],
      });
    },
    [],
  );

  const showSuccess = useCallback(
    (text: string, options?: AppSnackbarOptions) =>
      show("success", text, options),
    [show],
  );
  const showError = useCallback(
    (text: string, options?: AppSnackbarOptions) =>
      show("error", text, options),
    [show],
  );
  const showInfo = useCallback(
    (text: string, options?: AppSnackbarOptions) => show("info", text, options),
    [show],
  );
  const showWarning = useCallback(
    (text: string, options?: AppSnackbarOptions) =>
      show("warning", text, options),
    [show],
  );
  const showLoading = useCallback(
    (text: string, options?: AppSnackbarOptions) =>
      show("loading", text, options),
    [show],
  );
  const close = useCallback(() => closeSnackbarRef.current(), []);

  return {
    showSuccess,
    showError,
    showInfo,
    showWarning,
    showLoading,
    closeSnackbar: close,
  };
}
