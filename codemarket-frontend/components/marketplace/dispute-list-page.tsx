"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Filter, Loader2 } from "lucide-react";
import { ErrorState } from "@/components/common/error-state";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import {
  disputeReasonLabels,
} from "@/components/marketplace/dispute-labels";
import { Button, buttonClassName } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { disputeApi } from "@/lib/marketplace";
import type { Dispute, DisputeStatus } from "@/types/marketplace";

type Scope = "buyer" | "seller" | "admin";

const titleByScope: Record<Scope, string> = {
  buyer: "Tranh chấp của tôi",
  seller: "Tranh chấp người bán",
  admin: "Quản lý tranh chấp",
};

export function DisputeListPage({ scope }: { scope: Scope }) {
  const [items, setItems] = useState<Dispute[]>([]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<DisputeStatus | "">("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");

  async function load(nextPage = 1) {
    try {
      setLoading(true);
      setLoadError("");
      const params = { q, status: status || undefined, page: nextPage };
      const result =
        scope === "admin"
          ? await disputeApi.admin(params)
          : scope === "seller"
            ? await disputeApi.seller(params)
            : await disputeApi.mine(params);
      setItems(result.items);
      setMeta(pageMeta(result));
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "Không thể tải tranh chấp.",
      );
      setMessage(
        error instanceof Error ? error.message : "Không thể tải tranh chấp.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(1);
  }, []);

  const basePath =
    scope === "admin"
      ? "/admin/disputes"
      : scope === "seller"
        ? "/seller/disputes"
        : "/dashboard/disputes";

  return (
    <div
      className={
        scope === "buyer"
          ? "mx-auto max-w-[90rem] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8"
          : ""
      }
    >
      <div className="neo-panel mb-6 bg-paper p-6">
        <h1 className="neo-page-title">
          {titleByScope[scope]}
        </h1>
        <div className="mt-4 grid gap-3 md:grid-cols-[1fr_220px_auto]">
          <Input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Tìm mã đơn, sản phẩm"
          />
          <select
            value={status}
            onChange={(event) =>
              setStatus(event.target.value as DisputeStatus | "")
            }
            className="border-2 border-black bg-white px-3 py-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="open">Đang mở</option>
            <option value="in_review">Đang xem xét</option>
            <option value="resolved">Đã xử lý</option>
            <option value="rejected">Từ chối</option>
          </select>
          <Button type="button" disabled={loading} onClick={() => load(1)}>
            {loading ? (
              <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <Filter aria-hidden="true" className="h-4 w-4 shrink-0" />
            )}
            {loading ? "Đang lọc..." : "Lọc"}
          </Button>
        </div>
      </div>

      {loading && items.length === 0 ? (
        <div className="neo-card bg-white p-6 font-black uppercase">
          Đang tải tranh chấp...
        </div>
      ) : null}
      {loading && items.length > 0 ? (
        <p className="mb-3 text-sm font-black uppercase text-muted" role="status">
          Đang cập nhật tranh chấp...
        </p>
      ) : null}
      {!loading && loadError ? (
        <ErrorState message="Không thể tải tranh chấp. Vui lòng thử lại." />
      ) : null}
      {!loading && !loadError && items.length === 0 ? (
        <div className="neo-card bg-white p-6 font-black uppercase">
          Chưa có tranh chấp.
        </div>
      ) : null}

      <div className="grid gap-4">
        {items.map((item) => (
          <article key={item.id} className="neo-card bg-white p-5">
            <div className="flex flex-col justify-between items-start gap-3 sm:flex-row">
              <div className="min-w-0">
                <p
                  className="line-clamp-2 break-words text-lg font-black uppercase text-black sm:text-xl"
                  title={item.product.title}
                >
                  {item.product.title}
                </p>
                <p className="mt-1 break-all text-sm font-semibold text-muted">
                  {item.order.orderNumber} - {item.seller.shopName}
                </p>
              </div>
              <StatusBadge
                value={item.status}
                domain="dispute"
              />
            </div>
            <p className="mt-3 font-black uppercase text-muted">
              {disputeReasonLabels[item.reason] ?? "Lý do khác"}
            </p>
            <p className="mt-2 line-clamp-3 break-words font-semibold text-black">
              {item.description}
            </p>
            <Link
              href={`${basePath}/${item.id}`}
              className={buttonClassName("yellow", "mt-4")}
            >
              Xem chi tiết
            </Link>
          </article>
        ))}
      </div>
      <AdminPagination {...meta} disabled={loading} onPageChange={load} />
      <Toast message={message} type="error" />
    </div>
  );
}
