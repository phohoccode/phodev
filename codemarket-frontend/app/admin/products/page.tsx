"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import { adminApi } from "@/lib/admin";
import { formatCurrency } from "@/lib/utils";
import type { AdminProduct } from "@/types/admin";

export default function AdminProductsPage() {
  const [items, setItems] = useState<AdminProduct[]>([]);
  const [q, setQ] = useState("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);

  async function load(nextPage = meta.page) {
    try {
      setLoading(true);
      const result = await adminApi.products({ q, page: nextPage });
      setItems(result.items);
      setMeta(pageMeta(result));
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error ? error.message : "Không thể tải sản phẩm",
      );
    } finally {
      setLoading(false);
    }
  }
  async function action(id: string, fn: () => Promise<unknown>, ok: string) {
    if (!window.confirm("Xác nhận thao tác?")) return;
    try {
      setActionId(id);
      await fn();
      setToastType("success");
      setMessage(ok);
      await load();
    } catch (error) {
      setToastType("error");
      setMessage(error instanceof Error ? error.message : "Thao tác thất bại");
    } finally {
      setActionId(null);
    }
  }
  useEffect(() => {
    void load(1);
  }, []);

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <h1 className="text-4xl font-black uppercase text-black">Sản phẩm</h1>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm sản phẩm..."
          />
          <Button type="button" variant="pink" onClick={() => load(1)}>
            Tìm kiếm
          </Button>
        </div>
      </div>
      <div className="neo-card overflow-x-auto bg-white p-4">
        <table className="w-full min-w-[900px] table-fixed text-left">
          <colgroup>
            <col className="w-[280px]" />
            <col className="w-[180px]" />
            <col className="w-[140px]" />
            <col className="w-[120px]" />
            <col className="w-[130px]" />
            <col className="w-[240px]" />
          </colgroup>
          <thead>
            <tr className="border-b-2 border-black">
              <th className="p-3">Sản phẩm</th>
              <th className="p-3">Người bán</th>
              <th className="p-3">Giá</th>
              <th className="p-3">Đánh giá</th>
              <th className="p-3">Trạng thái</th>
              <th className="p-3">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="p-6 text-center font-black uppercase text-muted">Đang tải sản phẩm...</td>
              </tr>
            ) : null}
            {!loading && items.map((p) => (
              <tr
                key={p.id}
                className="border-b-2 border-black last:border-b-0"
              >
                <td className="min-w-0 p-3">
                  <p className="line-clamp-2 break-words font-black" title={p.title}>{p.title}</p>
                  <p className="truncate text-sm font-semibold text-muted" title={p.category?.name}>
                    {p.category?.name}
                  </p>
                </td>
                <td className="min-w-0 p-3 font-semibold">
                  <span className="block truncate" title={p.seller?.shopName ?? "-"}>
                    {p.seller?.shopName ?? "-"}
                  </span>
                </td>
                <td className="p-3 font-black tabular-nums" title={formatCurrency(p.price)}>{formatCurrency(p.price)}</td>
                <td className="p-3 font-black">
                  {p.averageRating.toFixed(1)} ({p.reviewCount})
                </td>
                <td className="p-3">
                  <StatusBadge value={p.status} />
                </td>
                <td className="p-3 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="yellow"
                    className="h-10"
                    disabled={actionId === p.id}
                    onClick={() =>
                      action(p.id, () => adminApi.approveProduct(p.id), "Đã duyệt")
                    }
                  >
                    Duyệt
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    className="h-10"
                    disabled={actionId === p.id}
                    onClick={() =>
                      action(
                        p.id,
                        () => adminApi.rejectProduct(p.id, "Bị từ chối bởi quản trị viên"),
                        "Đã từ chối",
                      )
                    }
                  >
                    Từ chối
                  </Button>
                  <Button
                    type="button"
                    variant="pink"
                    className="h-10"
                    disabled={actionId === p.id}
                    onClick={() =>
                      action(p.id, () => adminApi.hideProduct(p.id), "Đã ẩn")
                    }
                  >
                    Ẩn
                  </Button>
                  <Button
                    type="button"
                    variant="pink"
                    className="h-10"
                    disabled={actionId === p.id}
                    onClick={() =>
                      action(p.id, () => adminApi.deleteProduct(p.id), "Đã xóa")
                    }
                  >
                    Xóa
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <AdminPagination {...meta} onPageChange={load} />
      </div>
      <Toast message={message} type={toastType} />
    </div>
  );
}
