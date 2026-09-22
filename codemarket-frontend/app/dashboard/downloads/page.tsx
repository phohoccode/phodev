"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ErrorState } from "@/components/common/error-state";
import { ArrowRight, ChevronDown, Download, Loader2, RefreshCw } from "lucide-react";
import { Button, buttonClassName } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Pagination } from "@/components/ui/pagination";
import { Toast } from "@/components/ui/toast";
import { ExpandableText } from "@/components/ui/expandable-text";
import { downloadApi } from "@/lib/commerce";
import { formatCurrency, formatFileSize } from "@/lib/utils";
import type { DownloadFile, PurchasedProduct } from "@/types/order";

export default function DownloadsPage() {
  const [products, setProducts] = useState<PurchasedProduct[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    async function load() {
      setLoadError("");
      try {
        const result = await downloadApi.getPurchasedProductSummariesPage({ page: 1, limit: 20 });
        setProducts(result.items);
        setPage(result.page);
        setTotalPages(result.totalPages);
      } catch (error) {
        setLoadError(
          error instanceof Error
            ? error.message
            : "Không thể tải danh sách tải xuống.",
        );
        setToastType("error");
        setMessage(
          error instanceof Error
            ? error.message
            : "Không thể tải danh sách tải xuống.",
        );
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, []);

  async function handleDownload(fileId: string, fileName: string) {
    setDownloadingFileId(fileId);
    try {
      await downloadApi.downloadFile(fileId, fileName);
      setToastType("success");
      setMessage("Đang tải tệp...");
    } catch (error) {
      setToastType("error");
      setMessage(error instanceof Error ? error.message : "Tải tệp thất bại.");
    } finally {
      setDownloadingFileId(null);
      window.setTimeout(() => setMessage(""), 2600);
    }
  }

  return (
    <div className="mx-auto max-w-[90rem] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">Tài khoản</p>
        <h1 className="mt-2 neo-page-title">
          Tải xuống
        </h1>
      </div>

      {loading && products.length === 0 ? (
        <div className="neo-card p-6 font-black">
          Đang tải danh sách tải xuống...
        </div>
      ) : null}
      {loading && products.length > 0 ? (
        <p className="mb-3 text-sm font-black uppercase text-muted" role="status">
          Đang cập nhật danh sách tải xuống...
        </p>
      ) : null}

      {!loading && loadError ? (
        <ErrorState message="Không thể tải danh sách tải xuống. Vui lòng thử lại." />
      ) : null}
      {!loading && !loadError && products.length === 0 ? (
        <div className="neo-card bg-white p-8 text-center">
          <h2 className="neo-card-title">
            Chưa có sản phẩm nào được mua.
          </h2>
          <Link href="/products" className={buttonClassName("yellow", "mt-5")}>
            <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
            Mua sắm ngay
          </Link>
        </div>
      ) : null}

      <div className="grid gap-4">
        {products.map((item) => (
          <PurchasedProductCard
            key={item.product.id}
            item={item}
            downloadingFileId={downloadingFileId}
            onDownload={handleDownload}
          />
        ))}
      </div>
      {!loading ? (
        <Pagination
          page={page}
          totalPages={totalPages}
          disabled={loading}
          onPageChange={async (nextPage) => {
            setLoadError("");
            setLoading(true);
            try {
              const result =
                await downloadApi.getPurchasedProductSummariesPage({
                  page: nextPage,
                  limit: 20,
                });
              setProducts(result.items);
              setPage(result.page);
              setTotalPages(result.totalPages);
            } catch (error) {
              setLoadError(
                error instanceof Error
                  ? error.message
                  : "Không thể tải danh sách tải xuống.",
              );
              setToastType("error");
              setMessage(
                error instanceof Error
                  ? error.message
                  : "Không thể tải danh sách tải xuống.",
              );
            } finally {
              setLoading(false);
            }
          }}
        />
      ) : null}
      <Toast message={message} type={toastType} />
    </div>
  );
}

function PurchasedProductCard({
  item,
  downloadingFileId,
  onDownload,
}: {
  item: PurchasedProduct;
  downloadingFileId: string | null;
  onDownload: (fileId: string, fileName: string) => Promise<void>;
}) {
  const [history, setHistory] = useState<DownloadFile[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(
    (item.versionHistoryTotal ?? 0) > 0,
  );
  const [loadingMore, setLoadingMore] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const historyInFlightRef = useRef(false);
  const files = appendUniqueFiles(item.files, history);

  async function loadMore() {
    if (historyInFlightRef.current) return;
    historyInFlightRef.current = true;
    setLoadingMore(true);
    setHistoryError("");
    try {
      const result = await downloadApi.getProductFilesPage(item.product.id, {
        cursor: nextCursor ?? undefined,
        limit: 10,
      });
      setHistory((current) => appendUniqueFiles(current, result.items));
      setNextCursor(result.nextCursor);
      setHasMore(result.hasMore);
    } catch (error) {
      setHistoryError(
        error instanceof Error
          ? error.message
          : "Không thể tải thêm phiên bản.",
      );
    } finally {
      historyInFlightRef.current = false;
      setLoadingMore(false);
    }
  }

  return (
    <article className="neo-card bg-white p-5">
      <div className="flex flex-col justify-between gap-4 border-b-2 border-black pb-4 sm:flex-row sm:items-center">
        <div>
          <Link
            href={`/products/${item.product.slug}`}
            className="text-lg font-black uppercase text-black sm:text-xl"
          >
            {item.product.title}
          </Link>
          <p className="mt-1 text-sm font-semibold text-muted">
            {item.order.orderNumber} - {formatCurrency(item.product.price)}
          </p>
        </div>
        <StatusBadge value="paid" domain="order" size="md" />
      </div>

      <div className="mt-4 grid gap-3">
        <div className="grid gap-2 border-2 border-black bg-white p-3 text-sm font-bold sm:grid-cols-2">
          <p>
            Phiên bản khi mua:{" "}
            <strong>{item.purchasedVersion?.version ?? "Bản cũ"}</strong>
          </p>
          <p>
            Phiên bản hiện tại:{" "}
            <strong>{item.currentVersion?.version ?? "-"}</strong>
          </p>
        </div>
        {files.length === 0 ? (
          <p className="border-2 border-black bg-punch p-3 text-sm font-black text-black shadow-brutal-sm">
            Người bán chưa tải lên tệp.
          </p>
        ) : null}
        {files.map((file) => (
          <DownloadVersionCard
            key={file.id}
            file={file}
            downloading={downloadingFileId === file.id}
            onDownload={() => void onDownload(file.id, file.originalName)}
          />
        ))}
        {historyError ? (
          <div className="border-2 border-black bg-punch p-3">
            <p className="text-sm font-bold">{historyError}</p>
            <Button
              type="button"
              variant="secondary"
              className="mt-3"
              disabled={loadingMore}
              onClick={() => void loadMore()}
            >
              <RefreshCw aria-hidden="true" className="h-4 w-4 shrink-0" />
              Thử lại
            </Button>
          </div>
        ) : null}
        {hasMore && !historyError ? (
          <Button
            type="button"
            variant="secondary"
            className="justify-self-start"
            disabled={loadingMore}
            onClick={() => void loadMore()}
          >
            {loadingMore ? (
              <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0" />
            )}
            {loadingMore ? "Đang tải..." : "Xem thêm phiên bản"}
          </Button>
        ) : null}
      </div>
    </article>
  );
}

function DownloadVersionCard({
  file,
  downloading,
  onDownload,
}: {
  file: DownloadFile;
  downloading: boolean;
  onDownload: () => void;
}) {
  return (
    <div className="flex flex-col justify-between gap-3 border-2 border-black bg-paper p-3 shadow-brutal-sm sm:flex-row sm:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-black text-black">
            Phiên bản {file.version ?? "Bản cũ"}
          </p>
          {file.isCurrent ? (
            <StatusBadge value="current" domain="file_state" label="Mới nhất" />
          ) : null}
          {file.isPurchased ? (
            <StatusBadge
              value="purchased"
              presentation={{ label: "Đã mua", variant: "info" }}
            />
          ) : null}
        </div>
        <p className="mt-1 break-all font-bold text-black" title={file.originalName}>
          {file.originalName}
        </p>
        <p className="text-sm font-semibold text-muted">
          {file.fileExt.toUpperCase()} - {formatFileSize(file.size)}
        </p>
        {file.changelog ? (
          <ExpandableText
            text={file.changelog}
            maxLines={4}
            className="mt-2 text-sm font-semibold leading-6 text-muted"
          />
        ) : null}
      </div>
      <Button
        type="button"
        variant={file.isCurrent ? "yellow" : "secondary"}
        disabled={downloading}
        onClick={onDownload}
      >
        {downloading ? (
          <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
        ) : (
          <Download aria-hidden="true" className="h-4 w-4 shrink-0" />
        )}
        {downloading
          ? "Đang tải..."
          : file.isCurrent
            ? "Tải bản mới nhất"
            : `Tải ${file.version ?? "phiên bản"}`}
      </Button>
    </div>
  );
}

function appendUniqueFiles(current: DownloadFile[], incoming: DownloadFile[]) {
  const ids = new Set(current.map((file) => file.id));
  return [...current, ...incoming.filter((file) => !ids.has(file.id))];
}
