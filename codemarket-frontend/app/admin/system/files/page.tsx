"use client";

import Link from "next/link";
import { Download, FileArchive, Loader2, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button, buttonClassName } from "@/components/ui/button";
import { ActionMenu } from "@/components/ui/action-menu";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { formatFileSize } from "@/lib/utils";
import type {
  AdminProduct,
  AdminProductFileInventoryItem,
} from "@/types/admin";

type FileState = "current" | "historical" | "";
type FileType = "zip" | "rar" | "";
type ProductStatus = AdminProduct["status"] | "";

export default function AdminProductFilesInventoryPage() {
  const [items, setItems] = useState<AdminProductFileInventoryItem[]>([]);
  const [q, setQ] = useState("");
  const [seller, setSeller] = useState("");
  const [state, setState] = useState<FileState>("");
  const [fileType, setFileType] = useState<FileType>("");
  const [productStatus, setProductStatus] = useState<ProductStatus>("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [minSizeMb, setMinSizeMb] = useState("");
  const [maxSizeMb, setMaxSizeMb] = useState("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestRef = useRef(0);
  const retryPageRef = useRef(1);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  async function load(page = 1) {
    const requestId = ++requestRef.current;
    retryPageRef.current = page;
    setLoading(true);
    setError("");
    try {
      const result = await adminApi.productFileInventory({
        q: q.trim(),
        seller: seller.trim(),
        state,
        fileType,
        productStatus,
        fromDate,
        toDate,
        minSize: megabytesToBytes(minSizeMb),
        maxSize: megabytesToBytes(maxSizeMb),
        page,
      });
      if (requestId !== requestRef.current) return;
      setItems(result.items);
      setMeta(pageMeta(result));
    } catch (loadError) {
      if (requestId !== requestRef.current) return;
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Không thể tải danh sách tệp sản phẩm.",
      );
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }

  useEffect(() => {
    void load(1);
  }, []);

  async function download(file: AdminProductFileInventoryItem) {
    if (downloadingId) return;
    setDownloadingId(file.id);
    try {
      await adminApi.downloadProductFile(
        file.productId,
        file.id,
        file.originalName,
      );
      setToast({ message: "Đang tải tệp sản phẩm...", type: "success" });
    } catch (error) {
      setToast({
        message:
          error instanceof Error
            ? error.message
            : "Không thể tải tệp sản phẩm.",
        type: "error",
      });
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Quản lý tệp"
        description="Danh sách tệp sản phẩm từ dữ liệu hệ thống; không truy cập hoặc duyệt đối tượng R2 trực tiếp."
        actions={
          <span className="grid h-14 w-14 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
            <FileArchive aria-hidden="true" className="h-6 w-6" />
          </span>
        }
        toolbar={
          <form
            className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
            onSubmit={(event) => {
              event.preventDefault();
              void load(1);
            }}
          >
            <Input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Tên tệp hoặc sản phẩm..."
              aria-label="Tìm tệp hoặc sản phẩm"
            />
            <Input
              value={seller}
              onChange={(event) => setSeller(event.target.value)}
              placeholder="Tên hoặc slug người bán..."
              aria-label="Lọc người bán"
            />
            <FilterSelect
              label="Trạng thái phiên bản"
              value={state}
              onChange={(value) => setState(value as FileState)}
              options={[
                ["", "Tất cả phiên bản"],
                ["current", "Hiện tại"],
                ["historical", "Lịch sử"],
              ]}
            />
            <FilterSelect
              label="Định dạng tệp"
              value={fileType}
              onChange={(value) => setFileType(value as FileType)}
              options={[
                ["", "Tất cả định dạng"],
                ["zip", "ZIP"],
                ["rar", "RAR"],
              ]}
            />
            <FilterSelect
              label="Trạng thái sản phẩm"
              value={productStatus}
              onChange={(value) => setProductStatus(value as ProductStatus)}
              options={[
                ["", "Tất cả sản phẩm"],
                ["draft", "Bản nháp"],
                ["pending", "Chờ duyệt"],
                ["approved", "Đã duyệt"],
                ["rejected", "Từ chối"],
                ["hidden", "Đã ẩn"],
                ["admin_hidden", "Quản trị viên ẩn"],
              ]}
            />
            <Input
              type="date"
              value={fromDate}
              onChange={(event) => setFromDate(event.target.value)}
              aria-label="Tải lên từ ngày"
            />
            <Input
              type="date"
              value={toDate}
              onChange={(event) => setToDate(event.target.value)}
              aria-label="Tải lên đến ngày"
            />
            <Input
              type="number"
              min="0"
              step="0.1"
              inputMode="decimal"
              value={minSizeMb}
              onChange={(event) => setMinSizeMb(event.target.value)}
              placeholder="Dung lượng tối thiểu (MB)"
              aria-label="Dung lượng tối thiểu theo MB"
            />
            <Input
              type="number"
              min="0"
              step="0.1"
              inputMode="decimal"
              value={maxSizeMb}
              onChange={(event) => setMaxSizeMb(event.target.value)}
              placeholder="Dung lượng tối đa (MB)"
              aria-label="Dung lượng tối đa theo MB"
            />
            <Button type="submit" variant="pink" disabled={loading}>
              <Search aria-hidden="true" className="h-4 w-4" />
              Lọc
            </Button>
          </form>
        }
      />

      {error ? (
        <AdminErrorState
          message={error}
          onRetry={() => void load(retryPageRef.current)}
        />
      ) : null}

      <section className="neo-card overflow-x-auto bg-white p-4">
        <table className="w-full min-w-[1180px] table-fixed text-left">
          <colgroup>
            <col className="w-[250px]" />
            <col className="w-[220px]" />
            <col className="w-[180px]" />
            <col className="w-[110px]" />
            <col className="w-[110px]" />
            <col className="w-[120px]" />
            <col className="w-[160px]" />
            <col className="w-[260px]" />
          </colgroup>
          <thead>
            <tr className="border-b-2 border-black">
              <th className="p-3">Tệp</th>
              <th className="p-3">Sản phẩm</th>
              <th className="p-3">Người bán</th>
              <th className="p-3">Phiên bản</th>
              <th className="p-3">Dung lượng</th>
              <th className="p-3">Trạng thái</th>
              <th className="p-3">Ngày tải</th>
              <th className="p-3">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading && items.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-4">
                  <AdminLoadingState label="ĐANG TẢI DANH SÁCH TỆP..." />
                </td>
              </tr>
            ) : null}
            {!loading && !error && items.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="p-6 text-center font-black uppercase"
                >
                  Không có tệp phù hợp.
                </td>
              </tr>
            ) : null}
            {items.map((file) => (
              <tr
                key={file.id}
                className="border-b-2 border-black last:border-b-0"
              >
                <td className="min-w-0 p-3">
                  <p className="break-all font-black" title={file.originalName}>
                    {file.originalName}
                  </p>
                  <p className="mt-1 break-all text-xs font-semibold text-muted">
                    {file.mimeType}
                  </p>
                </td>
                <td className="min-w-0 p-3">
                  <Link
                    href={`/admin/products/${file.product.id}`}
                    className="line-clamp-2 break-words font-black hover:underline"
                  >
                    {file.product.title}
                  </Link>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <StatusBadge value={file.product.status} domain="product" />
                    {file.product.deletedAt ? (
                      <StatusBadge
                        value="inactive"
                        presentation={{
                          label: "Đã xóa mềm",
                          variant: "neutral",
                        }}
                      />
                    ) : null}
                  </div>
                </td>
                <td className="min-w-0 p-3">
                  <Link
                    href={`/admin/sellers/${file.product.seller.id}`}
                    className="break-words font-bold hover:underline"
                  >
                    {file.product.seller.shopName}
                  </Link>
                </td>
                <td className="p-3 font-black">
                  {file.version ? `v${file.version}` : "Bản cũ"}
                </td>
                <td className="p-3 font-bold tabular-nums">
                  {formatFileSize(file.size)}
                </td>
                <td className="p-3">
                  <StatusBadge
                    value={file.isCurrent ? "current" : "historical"}
                    domain="file_state"
                    label={file.isCurrent ? "Hiện tại" : "Lịch sử"}
                  />
                </td>
                <td className="p-3 text-sm font-bold">
                  {formatDateTime(file.createdAt)}
                </td>
                <td className="p-3">
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={`/admin/products/${file.product.id}`}
                      className={buttonClassName("secondary", "h-10")}
                    >
                      Xem sản phẩm
                    </Link>
                    <ActionMenu
                      label={`Thao tác khác cho tệp ${file.originalName}`}
                      items={[
                        {
                          key: "download",
                          label:
                            downloadingId === file.id
                              ? "Đang tải"
                              : "Tải xuống",
                          icon:
                            downloadingId === file.id ? (
                              <Loader2
                                aria-hidden="true"
                                className="h-4 w-4 animate-spin"
                              />
                            ) : (
                              <Download
                                aria-hidden="true"
                                className="h-4 w-4"
                              />
                            ),
                          disabled: downloadingId === file.id,
                          onSelect: () => void download(file),
                        },
                      ]}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {loading && items.length > 0 ? (
          <p
            className="mt-3 text-sm font-black uppercase text-muted"
            role="status"
          >
            Đang cập nhật danh sách tệp...
          </p>
        ) : null}
        <AdminPagination
          {...meta}
          disabled={loading}
          onPageChange={(page) => void load(page)}
        />
      </section>

      {toast ? <Toast message={toast.message} type={toast.type} /> : null}
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<[string, string]>;
}) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="h-12 border-2 border-black bg-white px-3 text-sm font-black shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
      aria-label={label}
    >
      {options.map(([optionValue, optionLabel]) => (
        <option key={optionValue || "all"} value={optionValue}>
          {optionLabel}
        </option>
      ))}
    </select>
  );
}

function formatDateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleString("vi-VN");
}

function megabytesToBytes(value: string) {
  if (!value) return undefined;
  const megabytes = Number(value);
  if (!Number.isFinite(megabytes) || megabytes < 0) return undefined;
  return Math.round(megabytes * 1024 * 1024);
}
