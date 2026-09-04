"use client";

import {
  AlertTriangle,
  Download,
  FileArchive,
  RefreshCw,
  Replace,
} from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmationSummary } from "@/components/ui/confirmation-summary";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { FileUploadField } from "@/components/ui/FileUploadField";
import { Toast } from "@/components/ui/toast";
import { MAX_SOURCE_FILE_SIZE_MB } from "@/lib/constants";
import { sellerApi } from "@/lib/seller";
import { formatFileSize } from "@/lib/utils";
import type {
  ProductStatus,
  SellerProductSource,
} from "@/types/seller";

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
  const replaceDescriptionId = useId();
  const [source, setSource] = useState<SellerProductSource | null>(null);
  const [sourceLoading, setSourceLoading] = useState(true);
  const [sourceError, setSourceError] = useState("");
  const [sourceDownloadLoading, setSourceDownloadLoading] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replaceError, setReplaceError] = useState("");
  const [replaceConfirmOpen, setReplaceConfirmOpen] = useState(false);
  const [replaceSubmitting, setReplaceSubmitting] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  async function loadSource() {
    setSourceLoading(true);
    setSourceError("");
    try {
      setSource(await sellerApi.getProductSource(productId));
    } catch (error) {
      setSourceError(
        error instanceof Error
          ? error.message
          : "Không thể tải thông tin tệp nguồn.",
      );
    } finally {
      setSourceLoading(false);
    }
  }

  useEffect(() => {
    void loadSource();
  }, [productId]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  function selectReplacement(file: File | null) {
    setReplaceError("");
    setReplaceFile(null);
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith(".zip") && !lowerName.endsWith(".rar")) {
      setReplaceError("Chỉ hỗ trợ tệp .zip hoặc .rar.");
      return;
    }
    if (file.type && !SOURCE_MIME_TYPES.has(file.type)) {
      setReplaceError("Loại tệp không hợp lệ. Vui lòng chọn tệp ZIP hoặc RAR.");
      return;
    }
    if (file.size > MAX_SOURCE_FILE_SIZE_MB * 1024 * 1024) {
      setReplaceError(
        `Tệp vượt quá dung lượng cho phép ${MAX_SOURCE_FILE_SIZE_MB} MB.`,
      );
      return;
    }

    setReplaceFile(file);
  }

  function closeReplaceDialog() {
    if (replaceSubmitting) return;
    setReplaceOpen(false);
    setReplaceFile(null);
    setReplaceError("");
  }

  async function downloadSource() {
    if (!source || sourceDownloadLoading) return;
    setSourceDownloadLoading(true);
    try {
      await sellerApi.downloadProductSource(productId, source.originalName);
      setToast({ message: "Đang tải tệp nguồn...", type: "success" });
    } catch (error) {
      setToast({
        message:
          error instanceof Error ? error.message : "Không thể tải tệp nguồn.",
        type: "error",
      });
    } finally {
      setSourceDownloadLoading(false);
    }
  }

  async function replaceSource() {
    if (!replaceFile || replaceSubmitting) return;
    setReplaceSubmitting(true);
    setReplaceError("");
    try {
      const updated = await sellerApi.replaceProductSource(
        productId,
        replaceFile,
      );
      setSource(updated);
      setReplaceConfirmOpen(false);
      setReplaceOpen(false);
      setReplaceFile(null);
      setToast({
        message: "Đã thay thế tệp nguồn thành công.",
        type: "success",
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Không thể thay thế tệp nguồn.";
      setReplaceError(message);
      setReplaceConfirmOpen(false);
      setReplaceOpen(true);
      setToast({ message, type: "error" });
    } finally {
      setReplaceSubmitting(false);
    }
  }

  return (
    <>
      <section className="neo-card mt-6 bg-white p-5" aria-labelledby="seller-source-title">
        <div className="flex items-start gap-3 border-b-2 border-black pb-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
            <FileArchive aria-hidden="true" className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-black uppercase text-muted">
              Tệp sản phẩm
            </p>
            <h2 id="seller-source-title" className="neo-card-title mt-1">
              Tệp nguồn hiện tại
            </h2>
          </div>
        </div>

        {sourceLoading ? (
          <p className="py-6 font-black" role="status">
            Đang tải thông tin tệp nguồn...
          </p>
        ) : null}

        {!sourceLoading && sourceError ? (
          <div className="mt-5 border-2 border-black bg-punch p-4">
            <p className="font-black">{sourceError}</p>
            <Button
              type="button"
              variant="secondary"
              className="mt-3"
              onClick={() => void loadSource()}
            >
              <RefreshCw aria-hidden="true" className="h-4 w-4" />
              Thử lại
            </Button>
          </div>
        ) : null}

        {!sourceLoading && !sourceError && source ? (
          <div className="mt-5">
            <div className="min-w-0 border-2 border-black bg-paper p-4 shadow-brutal-sm">
              <p
                className="break-all text-base font-black text-black sm:text-lg"
                title={source.originalName}
              >
                {source.originalName}
              </p>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                <Metadata label="Dung lượng" value={formatFileSize(source.size)} />
                <Metadata
                  label="Định dạng"
                  value={source.fileExt.replace(/^\./, "").toUpperCase() || "-"}
                />
                <Metadata label="Tải lên lúc" value={formatUploadedAt(source.createdAt)} />
                <Metadata label="Trạng thái" value="Đang sử dụng" />
              </dl>
            </div>

            {productStatus === "admin_hidden" ? (
              <p className="mt-4 flex items-start gap-2 border-2 border-black bg-punch p-3 text-sm font-bold">
                <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                Thay tệp không làm thay đổi trạng thái kiểm duyệt; chỉ Admin có
                thể khôi phục hiển thị sản phẩm.
              </p>
            ) : null}

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <Button
                type="button"
                variant="secondary"
                disabled={sourceDownloadLoading || replaceSubmitting}
                onClick={() => void downloadSource()}
              >
                <Download aria-hidden="true" className="h-4 w-4" />
                {sourceDownloadLoading ? "Đang tải xuống..." : "Tải xuống"}
              </Button>
              <Button
                type="button"
                variant="yellow"
                disabled={sourceDownloadLoading || replaceSubmitting}
                onClick={() => setReplaceOpen(true)}
              >
                <Replace aria-hidden="true" className="h-4 w-4" />
                Thay thế tệp
              </Button>
            </div>
          </div>
        ) : null}

        {!sourceLoading && !sourceError && !source ? (
          <div className="mt-5 border-2 border-black bg-acid p-4">
            <p className="font-black">
              {productStatus === "draft"
                ? "Chưa có tệp nguồn."
                : "Không tìm thấy tệp nguồn đang hoạt động."}
            </p>
            <Button
              type="button"
              variant="secondary"
              className="mt-3"
              onClick={() => setReplaceOpen(true)}
            >
              <Replace aria-hidden="true" className="h-4 w-4" />
              Chọn tệp nguồn
            </Button>
          </div>
        ) : null}
      </section>

      <Dialog
        open={replaceOpen}
        title="Thay thế tệp nguồn"
        size="md"
        onClose={closeReplaceDialog}
        closeOnBackdrop
        closeOnEscape
        lockBodyScroll
        hideFooter
        descriptionId={replaceDescriptionId}
      >
        <div className="grid gap-4">
          <p id={replaceDescriptionId} className="text-sm font-semibold leading-6 text-muted">
            Tệp mới sẽ thay thế tệp đang được sử dụng sau khi lưu thành công.
          </p>
          {source ? (
            <p className="min-w-0 break-all border-2 border-black bg-paper p-3 text-sm font-bold">
              Tệp hiện tại: {source.originalName}
            </p>
          ) : null}
          <FileUploadField
            label="Chọn tệp ZIP hoặc RAR"
            accept=".zip,.rar"
            value={replaceFile}
            onChange={selectReplacement}
            helperText={`Chỉ hỗ trợ .zip hoặc .rar, tối đa ${MAX_SOURCE_FILE_SIZE_MB}MB`}
            error={replaceError}
            disabled={replaceSubmitting}
            isUploading={replaceSubmitting}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Button type="button" variant="secondary" onClick={closeReplaceDialog}>
              Hủy
            </Button>
            <Button
              type="button"
              variant="yellow"
              disabled={!replaceFile || Boolean(replaceError) || replaceSubmitting}
              onClick={() => {
                setReplaceOpen(false);
                setReplaceConfirmOpen(true);
              }}
            >
              Tiếp tục
            </Button>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={replaceConfirmOpen}
        title="Xác nhận thay thế tệp nguồn?"
        description="Tệp mới sẽ trở thành source đang được sử dụng của sản phẩm. Tệp hiện tại chỉ được dọn dẹp sau khi tệp mới được lưu thành công."
        confirmText="Thay thế tệp"
        loading={replaceSubmitting}
        onConfirm={() => void replaceSource()}
        onClose={() => {
          if (!replaceSubmitting) {
            setReplaceConfirmOpen(false);
            setReplaceOpen(true);
          }
        }}
      >
        <ConfirmationSummary
          items={[
            { label: "Tệp mới", value: replaceFile?.name ?? "-" },
            { label: "Dung lượng", value: replaceFile ? formatFileSize(replaceFile.size) : "-" },
          ]}
        />
      </ConfirmDialog>

      {toast ? <Toast message={toast.message} type={toast.type} /> : null}
    </>
  );
}

function Metadata({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-black uppercase text-muted">{label}</dt>
      <dd className="mt-1 break-words font-black text-black">{value}</dd>
    </div>
  );
}

function formatUploadedAt(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleString("vi-VN");
}
