"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { Button, buttonClassName } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { Toast } from "@/components/ui/toast";
import { downloadApi } from "@/lib/commerce";
import { formatCurrency, formatFileSize } from "@/lib/utils";
import type { PurchasedProduct } from "@/types/order";

export default function DownloadsPage() {
  const [products, setProducts] = useState<PurchasedProduct[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    async function load() {
      try {
        const result = await downloadApi.getPurchasedProductsPage({ page: 1, limit: 20 });
        setProducts(result.items);
        setPage(result.page);
        setTotalPages(result.totalPages);
      } catch (error) {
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
      setMessage("Đang tải file...");
    } catch (error) {
      setToastType("error");
      setMessage(error instanceof Error ? error.message : "Tải file thất bại.");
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

      {loading ? (
        <div className="neo-card p-6 font-black">
          Đang tải danh sách tải xuống...
        </div>
      ) : null}

      {!loading && products.length === 0 ? (
        <div className="neo-card bg-white p-8 text-center">
          <h2 className="neo-card-title">
            Chưa có sản phẩm nào được mua.
          </h2>
          <Link href="/products" className={buttonClassName("yellow", "mt-5")}>
            Mua sắm ngay
          </Link>
        </div>
      ) : null}

      <div className="grid gap-4">
        {products.map((item) => (
          <article key={item.product.id} className="neo-card bg-white p-5">
            <div className="flex flex-col justify-between gap-4 border-b-2 border-black pb-4 sm:flex-row sm:items-center">
              <div>
                <Link
                  href={`/products/${item.product.slug}`}
                  className="text-lg font-black uppercase text-black sm:text-xl"
                >
                  {item.product.title}
                </Link>
                <p className="mt-1 text-sm font-semibold text-muted">
                  {item.order.orderNumber} -{" "}
                  {formatCurrency(item.product.price)}
                </p>
              </div>
              <span className="w-fit border-2 border-black bg-grass px-3 py-1 text-sm font-black uppercase shadow-brutal-sm">
                Đã thanh toán
              </span>
            </div>

            <div className="mt-4 grid gap-3">
              <div className="grid gap-2 border-2 border-black bg-white p-3 text-sm font-bold sm:grid-cols-2">
                <p>
                  Phiên bản khi mua:{" "}
                  <strong>
                    {item.purchasedVersion?.version ?? "Legacy"}
                  </strong>
                </p>
                <p>
                  Phiên bản hiện tại:{" "}
                  <strong>{item.currentVersion?.version ?? "-"}</strong>
                </p>
              </div>
              {item.files.length === 0 ? (
                <p className="border-2 border-black bg-punch p-3 text-sm font-black text-black shadow-brutal-sm">
                  Người bán chưa tải lên file.
                </p>
              ) : null}
              {item.files.map((file) => (
                <div
                  key={file.id}
                  className="flex flex-col justify-between gap-3 border-2 border-black bg-paper p-3 shadow-brutal-sm sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-black text-black">
                        Phiên bản {file.version ?? "Legacy"}
                      </p>
                      {file.isCurrent ? (
                        <span className="border-2 border-black bg-grass px-2 py-0.5 text-xs font-black uppercase">
                          Mới nhất
                        </span>
                      ) : null}
                      {file.isPurchased ? (
                        <span className="border-2 border-black bg-acid px-2 py-0.5 text-xs font-black uppercase">
                          Đã mua
                        </span>
                      ) : null}
                    </div>
                    <p
                      className="mt-1 break-all font-bold text-black"
                      title={file.originalName}
                    >
                      {file.originalName}
                    </p>
                    <p className="text-sm font-semibold text-muted">
                      {file.fileExt.toUpperCase()} -{" "}
                      {formatFileSize(file.size)}
                    </p>
                    {file.changelog ? (
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm font-semibold leading-6 text-muted">
                        {file.changelog}
                      </p>
                    ) : null}
                  </div>
                  <Button
                    type="button"
                    variant={file.isCurrent ? "yellow" : "secondary"}
                    disabled={downloadingFileId === file.id}
                    onClick={() => handleDownload(file.id, file.originalName)}
                  >
                    <Download className="h-4 w-4" />
                    {downloadingFileId === file.id
                      ? "Đang tải..."
                      : file.isCurrent
                        ? "Tải bản mới nhất"
                        : `Tải ${file.version ?? "phiên bản"}`}
                  </Button>
                </div>
              ))}
            </div>
          </article>
        ))}
      </div>
      {!loading ? <Pagination page={page} totalPages={totalPages} onPageChange={async (nextPage) => { const result = await downloadApi.getPurchasedProductsPage({ page: nextPage, limit: 20 }); setProducts(result.items); setPage(result.page); setTotalPages(result.totalPages); }} /> : null}
      <Toast message={message} type={toastType} />
    </div>
  );
}
