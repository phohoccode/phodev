"use client";

import { useEffect, useState } from "react";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import Link from "next/link";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import { buttonClassName } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { formatCurrency } from "@/lib/utils";
import type { PayoutRequest } from "@/types/seller";

export default function AdminPayoutsPage() {
  const [items, setItems] = useState<PayoutRequest[]>([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  async function load(page = 1) {
    try {
      setLoading(true);
      const result = await adminApi.payouts({ page });
      setItems(result.items);
      setMeta(pageMeta(result));
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Không thể tải yêu cầu rút tiền.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <h1 className="neo-page-title">Yêu cầu rút tiền</h1>
      </div>
      {loading ? (
        <AdminLoadingState label="ĐANG TẢI YÊU CẦU RÚT TIỀN..." />
      ) : null}
      <div className="grid gap-4">
        {items.map((item) => (
          <article key={item.id} className="neo-card bg-white p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <p className="text-lg font-black text-black sm:text-xl">
                  {formatCurrency(item.amount)}
                </p>
                <p className="truncate text-sm font-semibold text-muted">
                  {item.seller?.shopName} - {item.bankName}
                </p>
              </div>
              <StatusBadge value={item.status} />
            </div>
            <Link
              href={`/admin/payouts/${item.id}`}
              className={buttonClassName("yellow", "mt-4")}
            >
              Xem chi tiết
            </Link>
          </article>
        ))}
        {!items.length && !loading ? (
          <AdminEmptyState title="Chưa có yêu cầu rút tiền." />
        ) : null}
      </div>
      <AdminPagination {...meta} onPageChange={load} />
      <Toast message={message} type="error" />
    </div>
  );
}
