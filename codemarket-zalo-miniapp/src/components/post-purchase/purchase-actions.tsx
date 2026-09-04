import { useEffect, useRef, useState } from "react";
import { Box, Button, Icon, Input, Select, Text } from "zmp-ui";
import {
  disputesApi,
  refundsApi,
  reviewsApi,
  secureDownloadApi,
  type DownloadFile,
} from "@/services/post-purchase";
import { isZaloRuntime } from "@/services/zalo/runtime";
import { openWebview } from "zmp-sdk";
import { formatCurrency } from "@/utils/format";
import { StatusBadge } from "@/components/status-badge";
import { refundStatusLabel, refundStatusVariant } from "@/utils/status";
import {
  ConfirmModal,
  SNACKBAR_MESSAGES,
  useAppSnackbar,
} from "@/components/feedback";
import { getUserFacingErrorMessage, isAuthError } from "@/services/api/errors";

const disputeReasons = [
  ["download_failed", "Không tải được sản phẩm"],
  ["wrong_description", "Sản phẩm không đúng mô tả"],
  ["severe_bug", "Sản phẩm có lỗi nghiêm trọng"],
  ["different_preview", "Khác với bản xem trước"],
  ["seller_no_support", "Người bán không hỗ trợ"],
  ["other", "Lý do khác"],
] as const;

function formatFileSize(size?: number) {
  if (!size) return "";
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

export function PurchaseActions({
  orderId,
  orderItemId,
  productId,
  productTitle,
  paid,
  refund,
}: {
  orderId: string;
  orderItemId: string;
  productId: string;
  productTitle: string;
  paid: boolean;
  refund?: {
    id: string;
    status: string;
    amount?: number;
    reason?: string;
  } | null;
}) {
  const { showSuccess, showError, showLoading } = useAppSnackbar();
  const [files, setFiles] = useState<DownloadFile[]>([]);
  const [filesLoaded, setFilesLoaded] = useState(false);
  const [nextFileCursor, setNextFileCursor] = useState<string | null>(null);
  const [hasMoreFiles, setHasMoreFiles] = useState(false);
  const [fileLoading, setFileLoading] = useState(false);
  const [downloadingFile, setDownloadingFile] = useState<string>();
  const [fileError, setFileError] = useState<string>();
  const fileRequestRef = useRef(0);
  const fileRequestInFlightRef = useRef(false);
  const [eligibility, setEligibility] = useState<{
    canReview: boolean;
    hasReviewed: boolean;
  }>();
  const [eligibilityError, setEligibilityError] = useState<string>();
  const [rating, setRating] = useState(5);
  const [review, setReview] = useState("");
  const [reviewPending, setReviewPending] = useState(false);
  const [refundReason, setRefundReason] = useState("");
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [refundPending, setRefundPending] = useState(false);
  const [refundConfirmVisible, setRefundConfirmVisible] = useState(false);
  const [refundSubmitted, setRefundSubmitted] = useState(Boolean(refund));
  const [refundMessage, setRefundMessage] = useState<string>();
  const [disputeReason, setDisputeReason] = useState<string>(
    disputeReasons[0][0],
  );
  const [disputeDescription, setDisputeDescription] = useState("");
  const [attachments, setAttachments] = useState<File[]>([]);
  const [disputePending, setDisputePending] = useState(false);
  const [disputeConfirmVisible, setDisputeConfirmVisible] = useState(false);
  const [disputeSubmitted, setDisputeSubmitted] = useState(false);
  const [disputeMessage, setDisputeMessage] = useState<string>();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!paid) return;
    setEligibilityError(undefined);
    reviewsApi.eligibility(productId).then(setEligibility, (error: unknown) => {
      if (!isAuthError(error))
        setEligibilityError(
          getUserFacingErrorMessage(
            error,
            "Không thể kiểm tra điều kiện đánh giá. Vui lòng thử lại.",
          ),
        );
    });
  }, [paid, productId]);
  useEffect(() => {
    fileRequestRef.current += 1;
    fileRequestInFlightRef.current = false;
    setFiles([]);
    setFilesLoaded(false);
    setNextFileCursor(null);
    setHasMoreFiles(false);
    setFileError(undefined);
  }, [productId]);
  const loadFiles = (reset = false) => {
    if (fileRequestInFlightRef.current) return;
    const requestId = ++fileRequestRef.current;
    fileRequestInFlightRef.current = true;
    setFileLoading(true);
    setFileError(undefined);
    secureDownloadApi
      .filesPage(productId, reset ? undefined : nextFileCursor ?? undefined)
      .then((result) => {
        if (requestId !== fileRequestRef.current) return;
        setFiles((current) =>
          reset ? result.items : appendUniqueFiles(current, result.items),
        );
        setFilesLoaded(true);
        setNextFileCursor(result.nextCursor);
        setHasMoreFiles(result.hasMore);
      }, (error: unknown) => {
        if (requestId !== fileRequestRef.current) return;
        if (!isAuthError(error))
          setFileError(
            getUserFacingErrorMessage(error, "Không thể tải danh sách tệp."),
          );
      })
      .then(() => {
        if (requestId !== fileRequestRef.current) return;
        fileRequestInFlightRef.current = false;
        setFileLoading(false);
      });
  };
  const download = async (file: DownloadFile) => {
    setDownloadingFile(file.id);
    setFileError(undefined);
    const loadingTimer = globalThis.setTimeout(() => {
      showLoading(SNACKBAR_MESSAGES.downloadPreparing, {
        dedupeKey: `download:preparing:${file.id}`,
      });
    }, 250);
    try {
      const blob = await secureDownloadApi.file(file.id);
      const url = URL.createObjectURL(blob);
      if (isZaloRuntime()) {
        await openWebview({
          url,
          config: { style: "normal", leftButton: "back" },
        });
      } else {
        const link = document.createElement("a");
        link.href = url;
        link.download = file.originalName;
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
      globalThis.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      showSuccess(SNACKBAR_MESSAGES.downloadReady, {
        dedupeKey: `download:ready:${file.id}`,
      });
    } catch (error: unknown) {
      if (isAuthError(error)) return;
      showError(
        getUserFacingErrorMessage(error, SNACKBAR_MESSAGES.downloadError),
        {
          dedupeKey: `download:error:${file.id}`,
        },
      );
    } finally {
      globalThis.clearTimeout(loadingTimer);
      setDownloadingFile(undefined);
    }
  };
  const submitReview = () => {
    if (!review.trim() || review.trim().length > 2000 || reviewPending) return;
    setReviewPending(true);
    reviewsApi
      .create(productId, rating, review)
      .then(
        () => {
          setEligibility({ canReview: false, hasReviewed: true });
          setReview("");
          showSuccess(SNACKBAR_MESSAGES.reviewSubmitted);
        },
        (error: unknown) => {
          if (!isAuthError(error))
            showError(
              getUserFacingErrorMessage(
                error,
                SNACKBAR_MESSAGES.reviewSubmitError,
              ),
            );
        },
      )
      .then(() => setReviewPending(false));
  };
  const openRefundConfirmation = () => {
    if (
      !refundReason.trim() ||
      refundReason.trim().length < 10 ||
      refundPending
    )
      return;
    setRefundMessage(undefined);
    setRefundConfirmVisible(true);
  };
  const submitRefund = async () => {
    if (
      !refundReason.trim() ||
      refundReason.trim().length < 10 ||
      refundPending
    )
      return;
    setRefundPending(true);
    setRefundMessage(undefined);
    try {
      await refundsApi.request({
        orderId,
        orderItemId,
        reason: refundReason,
        bankCode,
        accountNumber,
        accountName,
      });
      setRefundSubmitted(true);
      setRefundReason("");
      setBankCode("");
      setAccountNumber("");
      setAccountName("");
      showSuccess(SNACKBAR_MESSAGES.refundSubmitted);
      setRefundConfirmVisible(false);
    } catch (error: unknown) {
      if (!isAuthError(error))
        setRefundMessage(
          getUserFacingErrorMessage(error, "Không thể gửi yêu cầu hoàn tiền."),
        );
    } finally {
      setRefundPending(false);
    }
  };
  const selectFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? []);
    if (
      selected.length > 5 ||
      selected.some(
        (file) =>
          file.size > 10 * 1024 * 1024 ||
          ![
            "image/jpeg",
            "image/png",
            "image/webp",
            "application/pdf",
          ].includes(file.type),
      )
    ) {
      setDisputeMessage(
        "Chỉ nhận tối đa 5 tệp JPG, PNG, WEBP hoặc PDF (mỗi tệp tối đa 10 MB).",
      );
      return;
    }
    setAttachments(selected);
    setDisputeMessage(undefined);
  };
  const openDisputeConfirmation = () => {
    if (disputeDescription.trim().length < 10 || disputePending) return;
    setDisputeMessage(undefined);
    setDisputeConfirmVisible(true);
  };
  const submitDispute = async () => {
    if (disputeDescription.trim().length < 10 || disputePending) return;
    setDisputePending(true);
    setDisputeMessage(undefined);
    try {
      await disputesApi.create({
        orderId,
        orderItemId,
        reason: disputeReason,
        description: disputeDescription,
        attachments,
      });
      setDisputeSubmitted(true);
      showSuccess(SNACKBAR_MESSAGES.disputeSubmitted);
      setDisputeDescription("");
      setAttachments([]);
      if (inputRef.current) inputRef.current.value = "";
      setDisputeConfirmVisible(false);
    } catch (error: unknown) {
      if (!isAuthError(error))
        setDisputeMessage(
          getUserFacingErrorMessage(error, "Không thể tạo tranh chấp."),
        );
    } finally {
      setDisputePending(false);
    }
  };
  if (!paid) return null;
  const cardClass = "mt-3 rounded-xl border border-line bg-surface p-4";
  const mutedClass =
    "mt-1.5 flex min-w-0 flex-wrap items-center gap-1 text-xs leading-tight text-muted";
  const errorClass =
    "mt-3 block break-words text-sm leading-normal text-danger";
  return (
    <>
      <Box className={cardClass}>
        <Text.Title size="normal">Tệp sản phẩm</Text.Title>
        <Text size="small" className={mutedClass}>
          Bạn có thể tải các tệp đã mua trong đơn hàng này.
        </Text>
        <div className="mt-3 flex flex-col gap-2">
          {" "}
          {!filesLoaded ? (
            <Button
              size="large"
              prefixIcon={
                fileLoading ? undefined : <Icon icon="zi-file" size={18} />
              }
              onClick={() => loadFiles(true)}
              loading={fileLoading}
            >
              Xem tệp có thể tải
            </Button>
          ) : null}
          {fileError ? <Text className={errorClass}>{fileError}</Text> : null}
          {files.map((file) => (
            <div
              className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-line py-2.5"
              key={file.id}
            >
              <Text size="small" className="min-w-0 flex-1 break-words">
                {file.originalName}{" "}
                {formatFileSize(file.size)
                  ? `· ${formatFileSize(file.size)}`
                  : ""}
              </Text>
              <Button
                className="shrink-0"
                size="small"
                variant="secondary"
                prefixIcon={
                  downloadingFile === file.id ? undefined : (
                    <Icon icon="zi-download" size={18} />
                  )
                }
                loading={downloadingFile === file.id}
                onClick={() => void download(file)}
              >
                Tải xuống
              </Button>
            </div>
          ))}
          {filesLoaded && hasMoreFiles ? (
            <Button
              size="large"
              variant="secondary"
              onClick={() => loadFiles(false)}
              loading={fileLoading}
            >
              {fileError ? "Thử lại" : "Xem thêm phiên bản"}
            </Button>
          ) : null}
        </div>
      </Box>
      <Box className={cardClass}>
        <Text.Title size="normal">Đánh giá sản phẩm</Text.Title>
        {eligibilityError ? (
          <Text role="alert" className={errorClass}>
            {eligibilityError}
          </Text>
        ) : eligibility?.hasReviewed ? (
          <Text className="mt-3 block">Đã gửi đánh giá cho sản phẩm này.</Text>
        ) : eligibility?.canReview ? (
          <div className="mt-3 flex flex-col gap-3">
            <div className="flex flex-wrap gap-1.5">
              {[1, 2, 3, 4, 5].map((value) => (
                <Button
                  key={value}
                  size="small"
                  variant={rating === value ? "primary" : "secondary"}
                  aria-label={`${value} sao`}
                  onClick={() => setRating(value)}
                  prefixIcon={
                    <Icon
                      icon={rating === value ? "zi-star-solid" : "zi-star"}
                      size={16}
                    />
                  }
                >
                  {value}
                </Button>
              ))}
            </div>
            <Input.TextArea
              label="Nội dung đánh giá"
              value={review}
              onChange={(event) => setReview(event.target.value)}
              placeholder="Chia sẻ trải nghiệm của bạn"
              maxLength={2000}
              autoHeight={false}
            />
            <Button
              fullWidth
              prefixIcon={
                reviewPending ? undefined : <Icon icon="zi-star" size={18} />
              }
              loading={reviewPending}
              disabled={review.trim().length === 0}
              onClick={submitReview}
            >
              Gửi đánh giá
            </Button>
          </div>
        ) : (
          <Text size="small" className={mutedClass}>
            Bạn có thể đánh giá sau khi đơn hàng được thanh toán.
          </Text>
        )}
      </Box>
      <Box className={cardClass}>
        <Text.Title size="normal">Yêu cầu hoàn tiền</Text.Title>
        {refund ? (
          <div className="mt-3 flex min-w-0 flex-wrap items-center justify-between gap-2.5">
            <StatusBadge
              label={refundStatusLabel(refund.status)}
              variant={refundStatusVariant(refund.status)}
            />
            {refund.amount ? (
              <Text className="max-w-full truncate text-base font-semibold leading-tight tabular-nums text-brand-strong">
                {formatCurrency(refund.amount)}
              </Text>
            ) : null}
          </div>
        ) : refundSubmitted ? (
          <Text className="mt-3 block">
            Đã gửi yêu cầu hoàn tiền. Vui lòng theo dõi trạng thái.
          </Text>
        ) : (
          <div className="mt-3 flex flex-col gap-3">
            <Input
              label="Lý do (tối thiểu 10 ký tự)"
              value={refundReason}
              onChange={(event) => setRefundReason(event.target.value)}
            />
            <Input
              label="Mã ngân hàng"
              value={bankCode}
              onChange={(event) =>
                setBankCode(event.target.value.toUpperCase())
              }
            />
            <Input
              label="Số tài khoản"
              value={accountNumber}
              onChange={(event) => setAccountNumber(event.target.value)}
            />
            <Input
              label="Tên chủ tài khoản"
              value={accountName}
              onChange={(event) => setAccountName(event.target.value)}
            />
            <Button
              fullWidth
              loading={refundPending}
              disabled={refundReason.trim().length < 10}
              onClick={openRefundConfirmation}
            >
              Gửi yêu cầu hoàn tiền
            </Button>
          </div>
        )}
        {refundMessage && !refundConfirmVisible ? (
          <Text className={errorClass}>{refundMessage}</Text>
        ) : null}
      </Box>
      <Box className={cardClass}>
        <Text.Title size="normal">Mở tranh chấp</Text.Title>
        {disputeSubmitted ? (
          <Text className="mt-3 block">
            Đã tạo tranh chấp. Bộ phận hỗ trợ sẽ xem xét sớm.
          </Text>
        ) : (
          <div className="mt-3 flex flex-col gap-3">
            <Text size="small" className="break-words">
              Sản phẩm: {productTitle}
            </Text>
            <Select
              label="Lý do tranh chấp"
              value={disputeReason}
              onChange={(value) => setDisputeReason(String(value))}
            >
              {disputeReasons.map(([value, label]) => (
                <Select.Option key={value} value={value} title={label}>
                  {label}
                </Select.Option>
              ))}
            </Select>
            <Input.TextArea
              label="Mô tả vấn đề"
              value={disputeDescription}
              onChange={(event) => setDisputeDescription(event.target.value)}
              placeholder="Mô tả vấn đề (tối thiểu 10 ký tự)"
              maxLength={3000}
              autoHeight={false}
            />
            <input
              className="hidden"
              ref={inputRef}
              type="file"
              multiple
              accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
              onChange={selectFiles}
            />
            <Button
              fullWidth
              variant="secondary"
              prefixIcon={<Icon icon="zi-upload" size={18} />}
              disabled={disputePending}
              onClick={() => inputRef.current?.click()}
            >
              Đính kèm tệp
            </Button>
            <Text size="small" className="text-xs leading-tight text-muted">
              {attachments.length
                ? `${attachments.length} tệp đã chọn`
                : "Tối đa 5 tệp, mỗi tệp 10 MB."}
            </Text>
            {attachments.length ? (
              <div className="grid grid-cols-1 gap-2 xs:grid-cols-2">
                {attachments.map((file) => (
                  <div
                    className="flex min-w-0 items-center gap-2 rounded-mini-compact bg-surface-muted p-2.5"
                    key={`${file.name}-${file.lastModified}`}
                  >
                    <span className="shrink-0 text-brand" aria-hidden="true">
                      <Icon
                        icon={
                          file.type.startsWith("image/")
                            ? "zi-photo"
                            : "zi-file"
                        }
                        size={18}
                      />
                    </span>
                    <span className="min-w-0 truncate text-xs leading-tight">
                      {file.name}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
            <Button
              fullWidth
              loading={disputePending}
              disabled={disputeDescription.trim().length < 10}
              onClick={openDisputeConfirmation}
            >
              Gửi tranh chấp
            </Button>
          </div>
        )}
        {disputeMessage && !disputeConfirmVisible ? (
          <Text className={errorClass}>{disputeMessage}</Text>
        ) : null}
      </Box>
      <ConfirmModal
        visible={refundConfirmVisible}
        title="Gửi yêu cầu hoàn tiền?"
        description="Vui lòng kiểm tra lại thông tin trước khi gửi. Sau khi gửi, yêu cầu sẽ được chuyển tới bộ phận xử lý."
        cancelText="Kiểm tra lại"
        confirmText="Gửi yêu cầu"
        loading={refundPending}
        error={refundConfirmVisible ? refundMessage : undefined}
        onCancel={() => setRefundConfirmVisible(false)}
        onConfirm={() => void submitRefund()}
      />
      <ConfirmModal
        visible={disputeConfirmVisible}
        title="Gửi tranh chấp?"
        description="Thông tin và bằng chứng đã gửi sẽ được dùng để xem xét tranh chấp. Hãy kiểm tra lại trước khi tiếp tục."
        cancelText="Kiểm tra lại"
        confirmText="Gửi tranh chấp"
        loading={disputePending}
        error={disputeConfirmVisible ? disputeMessage : undefined}
        onCancel={() => setDisputeConfirmVisible(false)}
        onConfirm={() => void submitDispute()}
      />
    </>
  );
}

function appendUniqueFiles(current: DownloadFile[], incoming: DownloadFile[]) {
  const ids = new Set(current.map((file) => file.id));
  return [...current, ...incoming.filter((file) => !ids.has(file.id))];
}
