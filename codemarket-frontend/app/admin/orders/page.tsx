"use client";

import { useEffect, useState } from "react";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { formatCurrency } from "@/lib/utils";
import type { AdminOrder } from "@/types/admin";

export default function AdminOrdersPage() {
  const [items, setItems] = useState<AdminOrder[]>([]);
  const [status, setStatus] = useState("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [message, setMessage] = useState("");
  async function load(nextPage = meta.page) {
    try {
      const result = await adminApi.orders({ status, page: nextPage });
      setItems(result.items);
      setMeta(pageMeta(result));
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Không thể tải đơn hàng",
      );
    }
  }
  useEffect(() => {
    void load(1);
  }, []);
  return (
    <div>
      <div className="neo-panel mb-6 bg-acid p-6">
        <h1 className="text-4xl font-black uppercase text-black">Đơn hàng</h1>
        <div className="mt-4 flex gap-3">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="neo-select max-w-xs"
          >
            <option value="">Tất cả</option>
            <option value="pending">Chờ xử lý</option>
            <option value="paid">Đã thanh toán</option>
            <option value="cancelled">Đã hủy</option>
            <option value="refunded">Đã hoàn tiền</option>
          </select>
          <Button type="button" variant="pink" onClick={() => load(1)}>
            Lọc
          </Button>
        </div>
      </div>
      <div className="grid gap-4">
        {items.map((o) => (
          <article key={o.id} className="neo-card bg-white p-5">
            <div className="flex justify-between gap-4 border-b-2 border-black pb-3">
              <div>
                <p className="font-black uppercase">{o.orderNumber}</p>
                <p className="text-sm font-semibold text-muted">
                  {o.user?.email}
                </p>
              </div>
              <StatusBadge value={o.status} />
            </div>
            <p className="mt-4 font-black">
              Tổng cộng: {formatCurrency(o.total)}
            </p>
          </article>
        ))}
      </div>
      <AdminPagination {...meta} onPageChange={load} />
      <Toast message={message} type="error" />
    </div>
  );
}
