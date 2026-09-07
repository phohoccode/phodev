"use client";

import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  Download,
  FileArchive,
  History,
  Loader2,
  Plus,
  RefreshCw,
} from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmationSummary } from "@/components/ui/confirmation-summary";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { FileUploadField } from "@/components/ui/FileUploadField";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { StatusBadge } from "@/components/ui/status-badge";
import { ExpandableText } from "@/components/ui/expandable-text";
import { MAX_SOURCE_FILE_SIZE_MB } from "@/lib/constants";
import { sellerApi, type ProductSourceUploadProgress } from "@/lib/seller";
import { ProductSourceUploadProgressView } from "@/components/seller/product-source-upload-progress";
import { formatFileSize } from "@/lib/utils";
import type { ProductStatus, SellerProductSource } from "@/types/seller";

const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;
const SOURCE_MIME_TYPES = new Set([
  "application/zip",
  "application/x-zip-compressed",
  "application/vnd.rar",
  "application/x-rar-compressed",
  "application/octet-stream",
]);

export function SellerProductFileSection({
  productId,
  productStatus,
}: {
  productId: string;
  productStatus: ProductStatus;
}) {
  const descriptionId = useId();
  const [currentVersion, setCurrentVersion] =
    useState<SellerProductSource | null>(null);
  const [history, setHistory] = useState<SellerProductSource[]>([]);
  const [historyNextCursor, setHistoryNextCursor] = useState<string | null>(null);
  const [historyHasMore, setHistoryHasMore] = useState(false);
  const [effectiveStatus, setEffectiveStatus] = useState(productStatus);
  const [currentLoading, setCurrentLoading] = useState(true);
  const [currentError, setCurrentError] = useState("");
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyLoadingMore, setHistoryLoadingMore] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const historyRequestRef = useRef(0);
  const historyInFlightRef = useRef(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [versionNumber, setVersionNumber] = useState("");
  const [changelog, setChangelog] = useState("");
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] =
    useState<ProductSourceUploadProgress | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  const publishBlocked =
    effectiveStatus === "pending" || effectiveStatus === "admin_hidden";

  const loadCurrentVersion = useCallback(async () => {
    setCurrentLoading(true);
    setCurrentError("");
    try {
      setCurrentVersion(await sellerApi.getProductSource(productId));
    } catch (error) {
      setCurrentError(
        error instanceof Error
          ? error.message
          : "Không thể tải phiên bản hiện tại.",
      );
    } finally {
      setCurrentLoading(false);
    }
  }, [productId]);

  const loadHistory = useCallback(
    async (cursor: string | undefined, replace: boolean) => {
      if (!replace && historyInFlightRef.current) return;
      const requestId = ++historyRequestRef.current;
      historyInFlightRef.current = true;
      if (replace) {
        setHistory([]);
        setHistoryNextCursor(null);
        setHistoryHasMore(false);
        setHistoryLoading(true);
      } else {
        setHistoryLoadingMore(true);
      }
      setHistoryError("");
      try {
        const result = await sellerApi.getProductVersionsPage(productId, {
          cursor,
          limit: 10,
        });
        if (requestId !== historyRequestRef.current) return;
        setHistory((current) =>
          replace ? result.items : appendUnique(current, result.items),
        );
        setHistoryNextCursor(result.nextCursor);
        setHistoryHasMore(result.hasMore);
      } catch (error) {
        if (requestId !== historyRequestRef.current) return;
        setHistoryError(
          error instanceof Error
            ? error.message
            : "Không thể tải lịch sử phiên bản.",
        );
      } finally {
        if (requestId === historyRequestRef.current) {
          historyInFlightRef.current = false;
          setHistoryLoading(false);
          setHistoryLoadingMore(false);
        }
      }
    },
    [productId],
  );

  useEffect(() => {
    setEffectiveStatus(productStatus);
  }, [productStatus]);

  useEffect(() => {
    void loadCurrentVersion();
    void loadHistory(undefined, true);
  }, [loadCurrentVersion, loadHistory]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => () => uploadAbortRef.current?.abort(), []);

  function openCreateDialog() {
    if (publishBlocked) return;
    setVersionNumber(suggestNextVersion(currentVersion?.version));
    setChangelog("");
    setSourceFile(null);
    setFormError("");
    setCreateOpen(true);
  }

  function closeCreateDialog() {
    if (submitting) return;
    setCreateOpen(false);
    setVersionNumber("");
    setChangelog("");
    setSourceFile(null);
    setFormError("");
  }

  function selectSource(file: File | null) {
    setFormError("");
    setSourceFile(null);
    if (!file) return;
    const name = file.name.toLowerCase();
    if (!name.endsWith(".zip") && !name.endsWith(".rar")) {
      setFormError("Chỉ hỗ trợ tệp .zip hoặc .rar.");
      return;
    }
    if (file.type && !SOURCE_MIME_TYPES.has(file.type)) {
      setFormError("Loại tệp không hợp lệ. Vui lòng chọn tệp ZIP hoặc RAR.");
      return;
    }
    if (file.size > MAX_SOURCE_FILE_SIZE_MB * 1024 * 1024) {
      setFormError(
        `Tệp vượt quá dung lượng cho phép ${MAX_SOURCE_FILE_SIZE_MB} MB.`,
      );
      return;
    }
    setSourceFile(file);
  }

  function proceedToConfirm() {
    const normalizedVersion = versionNumber.trim();
    const normalizedChangelog = changelog.trim();
    if (!VERSION_PATTERN.test(normalizedVersion)) {
      setFormError("Phiên bản phải có dạng major.minor.patch, ví dụ 1.2.0.");
      return;
    }
    if (!normalizedChangelog) {
      setFormError("Vui lòng nhập nội dung cập nhật.");
      return;
    }
    if (normalizedChangelog.length > 5000) {
      setFormError("Nội dung cập nhật không được vượt quá 5000 ký tự.");
      return;
    }
    if (!sourceFile) {
      setFormError("Vui lòng chọn tệp nguồn cho phiên bản mới.");
      return;
    }
    setVersionNumber(normalizedVersion);
    setChangelog(normalizedChangelog);
    setCreateOpen(false);
    setConfirmOpen(true);
  }

  async function createVersion() {
    if (!sourceFile || submitting) return;
    setSubmitting(true);
    setUploadProgress(null);
    setFormError("");
    let reachedFinalizing = false;
    const uploadController = new AbortController();
    uploadAbortRef.current = uploadController;
    try {
      await sellerApi.createProductVersion(
        productId,
        {
          version: versionNumber,
          changelog,
          file: sourceFile,
        },
        {
          onProgress: (progress) => {
            reachedFinalizing ||= progress.stage === "finalizing";
            setUploadProgress(progress);
          },
          signal: uploadController.signal,
        },
      );
      if (effectiveStatus === "approved") setEffectiveStatus("pending");
      await Promise.all([loadCurrentVersion(), loadHistory(undefined, true)]);
      setConfirmOpen(false);
      setCreateOpen(false);
      setSourceFile(null);
      setUploadProgress(null);
      setToast({
        message: "Đã tạo phiên bản sản phẩm thành công.",
        type: "success",
      });
    } catch (error) {
      setUploadProgress(null);
      const cause =
        error instanceof Error
          ? error.message
          : "Không thể tạo phiên bản sản phẩm.";
      const message = reachedFinalizing
        ? `Tệp đã tải lên nhưng không thể hoàn tất phiên bản. ${cause}`
        : cause;
      setFormError(message);
      setConfirmOpen(false);
      setCreateOpen(true);
      setToast({ message, type: "error" });
    } finally {
      uploadAbortRef.current = null;
      setSubmitting(false);
    }
  }

  async function downloadVersion(version: SellerProductSource) {
    if (downloadingId) return;
    setDownloadingId(version.id);
    try {
      await sellerApi.downloadProductVersion(
        productId,
        version.id,
        version.originalName,
      );
      setToast({ message: "Đang tải phiên bản...", type: "success" });
    } catch (error) {
      setToast({
        message:
          error instanceof Error ? error.message : "Không thể tải phiên bản.",
        type: "error",
      });
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <>
      <section
        className="neo-card mt-6 bg-white p-5"
        aria-labelledby="seller-versions-title"
      >
        <div className="flex flex-col justify-between gap-4 border-b-2 border-black pb-4 sm:flex-row sm:items-start">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
              <FileArchive aria-hidden="true" className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-black uppercase text-muted">
                Tệp sản phẩm
              </p>
              <h2 id="seller-versions-title" className="neo-card-title mt-1">
                Phiên bản sản phẩm
              </h2>
            </div>
          </div>
          <Button
            type="button"
            variant="yellow"
            disabled={currentLoading || publishBlocked}
            onClick={openCreateDialog}
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            Tạo phiên bản mới
          </Button>
        </div>

        {effectiveStatus === "approved" ? (
          <p className="mt-4 flex items-start gap-2 border-2 border-black bg-acid p-3 text-sm font-bold">
            <AlertTriangle
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0"
            />
            Phiên bản mới sẽ đưa sản phẩm về trạng thái chờ duyệt trước khi tiếp
            tục hiển thị công khai.
          </p>
        ) : null}
        {effectiveStatus === "pending" ? (
          <p className="mt-4 border-2 border-black bg-paper p-3 text-sm font-bold">
            Sản phẩm đang chờ duyệt. Không thể tạo thêm phiên bản cho tới khi
            quá trình kiểm duyệt hoàn tất.
          </p>
        ) : null}
        {effectiveStatus === "admin_hidden" ? (
          <p className="mt-4 flex items-start gap-2 border-2 border-black bg-punch p-3 text-sm font-bold">
            <AlertTriangle
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0"
            />
            Sản phẩm đang bị quản trị viên ẩn. Người bán không thể xuất bản phiên bản mới.
          </p>
        ) : null}

        {currentLoading ? (
          <p className="py-6 font-black" role="status">
            Đang tải phiên bản hiện tại...
          </p>
        ) : null}
        {!currentLoading && currentError ? (
          <div className="mt-5 border-2 border-black bg-punch p-4">
            <p className="font-black">{currentError}</p>
            <Button
              type="button"
              variant="secondary"
              className="mt-3"
              onClick={() => void loadCurrentVersion()}
            >
              <RefreshCw aria-hidden="true" className="h-4 w-4" />
              Thử lại
            </Button>
          </div>
        ) : null}

        {!currentLoading && !currentError && currentVersion ? (
          <div className="mt-5">
            <p className="neo-label mb-3">Phiên bản hiện tại</p>
            <VersionCard
              version={currentVersion}
              current
              downloading={downloadingId === currentVersion.id}
              onDownload={() => void downloadVersion(currentVersion)}
            />
          </div>
        ) : null}

        {!currentLoading && !currentError && !currentVersion ? (
          <div className="mt-5 border-2 border-black bg-punch p-4">
            <p className="font-black">
              Không tìm thấy phiên bản nguồn hiện tại.
            </p>
          </div>
        ) : null}

        <div className="mt-6">
            <p className="neo-label flex items-center gap-2">
              <History aria-hidden="true" className="h-4 w-4" />
              Lịch sử phiên bản
            </p>
            {historyLoading ? (
              <p className="mt-3 border-2 border-black bg-paper p-4 font-bold" role="status">
                Đang tải lịch sử phiên bản...
              </p>
            ) : null}
            {!historyLoading && historyError ? (
              <div className="mt-3 border-2 border-black bg-punch p-4">
                <p className="font-black">{historyError}</p>
                <Button
                  type="button"
                  variant="secondary"
                  className="mt-3"
                  onClick={() =>
                    void loadHistory(
                      history.length ? historyNextCursor ?? undefined : undefined,
                      history.length === 0,
                    )
                  }
                >
                  <RefreshCw aria-hidden="true" className="h-4 w-4" />
                  Thử lại
                </Button>
              </div>
            ) : null}
            {!historyLoading && history.length > 0 ? (
            <div className="mt-3 grid gap-4">
              {history.map((version) => (
                <VersionCard
                  key={version.id}
                  version={version}
                  downloading={downloadingId === version.id}
                  onDownload={() => void downloadVersion(version)}
                />
              ))}
              {historyHasMore && historyNextCursor && !historyError ? (
                <Button
                  type="button"
                  variant="secondary"
                  className="justify-self-start"
                  disabled={historyLoadingMore}
                  onClick={() => void loadHistory(historyNextCursor, false)}
                >
                  <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0" />
                  {historyLoadingMore ? "Đang tải..." : "Xem thêm"}
                </Button>
              ) : null}
            </div>
            ) : null}
            {!historyLoading && !historyError && history.length === 0 ? (
              <p className="mt-3 border-2 border-black bg-paper p-4 font-bold">
                Chưa có phiên bản trước đó.
              </p>
            ) : null}
          </div>
      </section>

      <Dialog
        open={createOpen}
        title="Tạo phiên bản mới"
        size="md"
        onClose={closeCreateDialog}
        closeOnBackdrop
        closeOnEscape
        lockBodyScroll
        hideFooter
        descriptionId={descriptionId}
      >
        <div className="grid gap-4">
          <p id={descriptionId} className="text-sm font-semibold text-muted">
            Phiên bản và tệp nguồn đã xuất bản là bất biến. Nếu cần sửa tệp nguồn, hãy
            tạo một phiên bản cao hơn.
          </p>
          <div className="grid gap-2">
            <label htmlFor={`${descriptionId}-version`} className="neo-label">
              Phiên bản
            </label>
            <Input
              id={`${descriptionId}-version`}
              value={versionNumber}
              maxLength={32}
              placeholder="1.1.0"
              disabled={submitting}
              onChange={(event) => {
                setVersionNumber(event.target.value);
                setFormError("");
              }}
            />
          </div>
          <div className="grid gap-2">
            <label htmlFor={`${descriptionId}-changelog`} className="neo-label">
              Nội dung cập nhật
            </label>
            <textarea
              id={`${descriptionId}-changelog`}
              className="neo-input min-h-32 resize-y p-3"
              value={changelog}
              maxLength={5000}
              disabled={submitting}
              placeholder="Mô tả thay đổi, sửa lỗi hoặc tính năng mới..."
              onChange={(event) => {
                setChangelog(event.target.value);
                setFormError("");
              }}
            />
            <p className="text-right text-xs font-bold text-muted">
              {changelog.length}/5000
            </p>
          </div>
          <FileUploadField
            label="Tệp nguồn phiên bản"
            accept=".zip,.rar"
            value={sourceFile}
            onChange={selectSource}
            helperText={`Chỉ hỗ trợ .zip hoặc .rar, tối đa ${MAX_SOURCE_FILE_SIZE_MB}MB`}
            error={formError}
            disabled={submitting}
            isUploading={submitting}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Button
              type="button"
              variant="secondary"
              onClick={closeCreateDialog}
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="yellow"
              disabled={submitting}
              onClick={proceedToConfirm}
            >
              <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
              Tiếp tục
            </Button>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={confirmOpen}
        title="Xác nhận tạo phiên bản?"
        description="Phiên bản mới sẽ trở thành tệp nguồn hiện tại. Tệp nguồn của các phiên bản cũ vẫn được giữ lại cho lịch sử và quyền tải xuống."
        confirmText="Tạo phiên bản"
        loading={submitting}
        onConfirm={() => void createVersion()}
        onClose={() => {
          if (!submitting) {
            setConfirmOpen(false);
            setCreateOpen(true);
          }
        }}
      >
        <div className="grid gap-4">
          <ConfirmationSummary
            items={[
              { label: "Phiên bản", value: versionNumber || "-" },
              { label: "Tệp nguồn", value: sourceFile?.name ?? "-" },
              {
                label: "Dung lượng",
                value: sourceFile ? formatFileSize(sourceFile.size) : "-",
              },
            ]}
          />
          {sourceFile && uploadProgress ? (
            <div className="grid gap-3">
              <ProductSourceUploadProgressView
                fileName={sourceFile.name}
                progress={uploadProgress}
              />
              {uploadProgress.stage !== "finalizing" ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => uploadAbortRef.current?.abort()}
                >
                  Hủy tải lên
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </ConfirmDialog>

      {toast ? <Toast message={toast.message} type={toast.type} /> : null}
    </>
  );
}

function VersionCard({
  version,
  current = false,
  downloading,
  onDownload,
}: {
  version: SellerProductSource;
  current?: boolean;
  downloading: boolean;
  onDownload: () => void;
}) {
  return (
    <article className="min-w-0 border-2 border-black bg-paper p-4 shadow-brutal-sm">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-black text-black">
              {version.version ?? "Bản cũ"}
            </h3>
            {current ? (
              <StatusBadge value="current" domain="file_state" label="Hiện tại" />
            ) : null}
          </div>
          <p className="mt-2 break-all font-black" title={version.originalName}>
            {version.originalName}
          </p>
          <p className="mt-1 text-sm font-semibold text-muted">
            {formatFileSize(version.size)} ·{" "}
            {version.fileExt.replace(/^\./, "").toUpperCase()} ·{" "}
            {formatPublishedAt(version.publishedAt ?? version.createdAt)}
          </p>
        </div>
        <Button
          type="button"
          variant={current ? "yellow" : "secondary"}
          disabled={downloading}
          onClick={onDownload}
        >
          {downloading ? (
            <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
          ) : (
            <Download aria-hidden="true" className="h-4 w-4 shrink-0" />
          )}
          {downloading ? "Đang tải..." : "Tải xuống"}
        </Button>
      </div>
      {version.changelog ? (
        <ExpandableText
          text={version.changelog}
          maxLines={5}
          className="mt-4 border-t-2 border-black pt-3 text-sm font-semibold leading-6"
        />
      ) : null}
    </article>
  );
}

function suggestNextVersion(current?: string | null) {
  if (!current || !VERSION_PATTERN.test(current)) return "1.0.0";
  const [major, minor, patch] = current.split(".");
  return `${major}.${minor}.${incrementDecimalString(patch)}`;
}

function incrementDecimalString(value: string) {
  const digits = value.split("");
  let carry = 1;
  for (let index = digits.length - 1; index >= 0 && carry; index -= 1) {
    const next = Number(digits[index]) + carry;
    digits[index] = String(next % 10);
    carry = next >= 10 ? 1 : 0;
  }
  return carry ? `1${digits.join("")}` : digits.join("");
}

function formatPublishedAt(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleString("vi-VN");
}

function appendUnique(
  current: SellerProductSource[],
  incoming: SellerProductSource[],
) {
  const ids = new Set(current.map((version) => version.id));
  return [
    ...current,
    ...incoming.filter((version) => !ids.has(version.id)),
  ];
}
