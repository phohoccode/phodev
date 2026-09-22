"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Download,
  ArrowRight,
  FileArchive,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button, buttonClassName } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { ExpandableText } from "@/components/ui/expandable-text";
import { adminApi } from "@/lib/admin";
import { formatFileSize } from "@/lib/utils";
import type {
  AdminProductFile,
  AdminProductFileSummaryResult,
} from "@/types/admin";

export default function AdminProductFilesPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<AdminProductFileSummaryResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<AdminProductFile[]>([]);
  const [historyNextCursor, setHistoryNextCursor] = useState<string | null>(
    null,
  );
  const [historyHasMore, setHistoryHasMore] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyLoadingMore, setHistoryLoadingMore] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const historyRequestRef = useRef(0);
  const historyInFlightRef = useRef(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await adminApi.productFileSummary(id));
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Không thể tải thông tin tệp sản phẩm.",
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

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
        const result = await adminApi.productVersionHistory(id, {
          cursor,
          limit: 10,
        });
        if (requestId !== historyRequestRef.current) return;
        setHistory((current) =>
          replace ? result.items : appendUnique(current, result.items),
        );
        setHistoryNextCursor(result.nextCursor);
        setHistoryHasMore(result.hasMore);
      } catch (loadError) {
        if (requestId !== historyRequestRef.current) return;
        setHistoryError(
          loadError instanceof Error
            ? loadError.message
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
    [id],
  );

  useEffect(() => {
    void load();
    void loadHistory(undefined, true);
  }, [load, loadHistory]);

  async function download(file: AdminProductFile) {
    if (downloadingId) return;
    setDownloadingId(file.id);
    try {
      await adminApi.downloadProductFile(id, file.id, file.originalName);
      setToast({ message: "Đang tải tệp sản phẩm...", type: "success" });
    } catch (downloadError) {
      setToast({
        message:
          downloadError instanceof Error
            ? downloadError.message
            : "Không thể tải tệp sản phẩm.",
        type: "error",
      });
    } finally {
      setDownloadingId(null);
    }
  }

  if (loading) {
    return <AdminLoadingState label="ĐANG TẢI TỆP SẢN PHẨM..." />;
  }

  if (error || !data) {
    return (
      <section className="neo-card bg-punch p-5">
        <p className="font-black">{error || "Không tìm thấy sản phẩm."}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button type="button" variant="yellow" onClick={() => void load()}>
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Thử lại
          </Button>
          <Link href="/admin/products" className={buttonClassName("secondary")}>
            Quay lại sản phẩm
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Tệp sản phẩm"
        description="Kiểm tra tệp nguồn hiện tại và lịch sử phiên bản theo dữ liệu hệ thống."
        actions={
          <Link href="/admin/products" className={buttonClassName("secondary")}>
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            Sản phẩm
          </Link>
        }
      />

      <section className="neo-card bg-white p-5">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="break-words text-xl font-black uppercase">
                {data.product.title}
              </h2>
              <StatusBadge value={data.product.status} domain="product" />
              {data.product.deletedAt ? (
                <StatusBadge
                  value="inactive"
                  presentation={{ label: "Đã xóa mềm", variant: "neutral" }}
                />
              ) : null}
            </div>
            <p className="mt-2 text-sm font-semibold text-muted">
              {data.product.category.name} · {data.product.seller.shopName}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/admin/sellers/${data.product.seller.id}`}
              className={buttonClassName("secondary")}
            >
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
              Trang người bán
            </Link>
            {data.product.status === "approved" && !data.product.deletedAt ? (
              <Link
                href={`/products/${data.product.slug}`}
                className={buttonClassName("secondary")}
              >
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
                Xem sản phẩm
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      <section className="neo-card bg-white p-5">
        <div className="flex items-center gap-3 border-b-2 border-black pb-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
            <FileArchive aria-hidden="true" className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs font-black uppercase text-muted">
              Phiên bản hiện tại
            </p>
            <h2 className="text-xl font-black uppercase">Tệp nguồn hiện tại</h2>
          </div>
        </div>
        {data.currentSource ? (
          <div className="mt-4">
            <ProductFileCard
              file={data.currentSource}
              downloading={downloadingId === data.currentSource.id}
              onDownload={() => void download(data.currentSource!)}
            />
          </div>
        ) : (
          <p className="mt-4 border-2 border-black bg-paper p-4 font-bold">
            Sản phẩm chưa có tệp nguồn hiện tại khả dụng.
          </p>
        )}
      </section>

      <section className="neo-card bg-white p-5">
        <h2 className="text-xl font-black uppercase">Lịch sử phiên bản</h2>
        <p className="mt-1 text-sm font-semibold text-muted">
          Các phiên bản trước được giữ lại làm lịch sử kiểm tra bất biến; quản
          trị viên chỉ có thể tải xuống để kiểm tra.
        </p>
        {historyLoading ? (
          <p
            className="mt-4 border-2 border-black bg-paper p-4 font-bold"
            role="status"
          >
            Đang tải lịch sử phiên bản...
          </p>
        ) : null}
        {!historyLoading && historyError ? (
          <div className="mt-4 border-2 border-black bg-punch p-4">
            <p className="font-bold">{historyError}</p>
            <Button
              type="button"
              variant="secondary"
              className="mt-3"
              onClick={() =>
                void loadHistory(
                  history.length ? (historyNextCursor ?? undefined) : undefined,
                  history.length === 0,
                )
              }
            >
              <RefreshCw aria-hidden="true" className="h-4 w-4" />
              Thử lại
            </Button>
          </div>
        ) : null}
        {!historyLoading && history.length ? (
          <div className="mt-4 grid gap-4">
            {history.map((file) => (
              <ProductFileCard
                key={file.id}
                file={file}
                downloading={downloadingId === file.id}
                onDownload={() => void download(file)}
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
                {historyLoadingMore ? "Đang tải..." : "Xem thêm"}
              </Button>
            ) : null}
          </div>
        ) : null}
        {!historyLoading && !historyError && history.length === 0 ? (
          <p className="mt-4 border-2 border-black bg-paper p-4 font-bold">
            Chưa có phiên bản lịch sử được giữ lại.
          </p>
        ) : null}
      </section>

      {toast ? <Toast message={toast.message} type={toast.type} /> : null}
    </div>
  );
}

function ProductFileCard({
  file,
  downloading,
  onDownload,
}: {
  file: AdminProductFile;
  downloading: boolean;
  onDownload: () => void;
}) {
  return (
    <article className="min-w-0 border-2 border-black bg-paper p-4 shadow-brutal-sm">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-black">v{file.version ?? "Bản cũ"}</h3>
            <StatusBadge
              value={file.isCurrent ? "current" : "historical"}
              domain="file_state"
              label={file.isCurrent ? "Đang sử dụng" : "Lịch sử"}
            />
          </div>
          <p
            className="mt-2 break-all text-lg font-black"
            title={file.originalName}
          >
            {file.originalName}
          </p>
          <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-5">
            <FileMetadata
              label="Dung lượng"
              value={formatFileSize(file.size)}
            />
            <FileMetadata
              label="Định dạng"
              value={file.fileExt.replace(/^\./, "").toUpperCase()}
            />
            <FileMetadata label="MIME" value={file.mimeType} breakAll />
            <FileMetadata
              label="Tải lên lúc"
              value={formatDateTime(file.createdAt)}
            />
            <FileMetadata
              label="Xuất bản lúc"
              value={
                file.publishedAt
                  ? formatDateTime(file.publishedAt)
                  : "Chưa xuất bản"
              }
            />
          </dl>
          {file.changelog ? (
            <ExpandableText
              text={file.changelog}
              maxLines={5}
              className="mt-3 border-t-2 border-black pt-3 text-sm font-semibold"
            />
          ) : null}
        </div>
        <Button
          type="button"
          variant="yellow"
          className="shrink-0"
          disabled={downloading}
          onClick={onDownload}
        >
          {downloading ? (
            <Loader2
              aria-hidden="true"
              className="h-4 w-4 shrink-0 animate-spin"
            />
          ) : (
            <Download aria-hidden="true" className="h-4 w-4 shrink-0" />
          )}
          {downloading ? "Đang tải..." : "Tải xuống để kiểm tra"}
        </Button>
      </div>
    </article>
  );
}

function FileMetadata({
  label,
  value,
  breakAll = false,
}: {
  label: string;
  value: string;
  breakAll?: boolean;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-black uppercase text-muted">{label}</dt>
      <dd
        className={`mt-0.5 font-bold ${breakAll ? "break-all" : "break-words"}`}
      >
        {value}
      </dd>
    </div>
  );
}

function formatDateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleString("vi-VN");
}

function appendUnique(
  current: AdminProductFile[],
  incoming: AdminProductFile[],
) {
  const ids = new Set(current.map((file) => file.id));
  return [...current, ...incoming.filter((file) => !ids.has(file.id))];
}
