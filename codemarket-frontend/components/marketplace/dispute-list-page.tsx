"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ErrorState } from "@/components/common/error-state";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import {
  AdminFilterField,
  AdminListToolbar,
  adminFilterControlClassName,
} from "@/components/admin/admin-list-toolbar";
import { StatusBadge } from "@/components/admin/status-badge";
import { disputeReasonLabels } from "@/components/marketplace/dispute-labels";
import { buttonClassName } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { disputeApi } from "@/lib/marketplace";
import { getUserFacingErrorMessage } from "@/lib/api";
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
  const appliedQRef = useRef("");
  const appliedStatusRef = useRef<DisputeStatus | "">("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");

  async function load(
    nextPage = 1,
    nextQ = appliedQRef.current,
    nextStatus = appliedStatusRef.current,
  ) {
    try {
      setLoading(true);
      setLoadError("");
      const params = {
        q: nextQ.trim() || undefined,
        status: nextStatus || undefined,
        page: nextPage,
      };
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
        getUserFacingErrorMessage(error, "Không thể tải tranh chấp."),
      );
      setMessage(
        getUserFacingErrorMessage(error, "Không thể tải tranh chấp."),
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(1, "", "");
  }, []);

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    appliedQRef.current = q.trim();
    appliedStatusRef.current = status;
    void load(1, appliedQRef.current, appliedStatusRef.current);
  }

  function resetFilters() {
    setQ("");
    setStatus("");
    appliedQRef.current = "";
    appliedStatusRef.current = "";
    void load(1);
  }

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
        <h1 className="neo-page-title mb-6">{titleByScope[scope]}</h1>
        <AdminListToolbar
          onSubmit={submitFilters}
          onReset={resetFilters}
          canReset={Boolean(q.trim() || status)}
          loading={loading}
        >
          <AdminFilterField
            label="Tìm kiếm"
            className="min-w-0 flex-1 basis-full"
          >
            <Input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Tìm mã đơn, sản phẩm"
              aria-label="Tìm tranh chấp"
            />
          </AdminFilterField>
          <AdminFilterField label="Trạng thái">
            <select
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as DisputeStatus | "")
              }
              className={adminFilterControlClassName}
              aria-label="Lọc trạng thái tranh chấp"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="open">Đang mở</option>
              <option value="in_review">Đang xem xét</option>
              <option value="resolved">Đã xử lý</option>
              <option value="rejected">Bị từ chối</option>
            </select>
          </AdminFilterField>
        </AdminListToolbar>
      </div>

      {loading && items.length === 0 ? (
        <div className="neo-card bg-white p-6 font-black uppercase">
          Đang tải tranh chấp...
        </div>
      ) : null}
      {loading && items.length > 0 ? (
        <p
          className="mb-3 text-sm font-black uppercase text-muted"
          role="status"
        >
          Đang cập nhật tranh chấp...
        </p>
      ) : null}
      {!loading && loadError ? (
        <ErrorState message="Không thể tải tranh chấp. Vui lòng thử lại." />
      ) : null}
      {!loading && !loadError && items.length === 0 ? (
        <div className="neo-card bg-white p-6 font-black uppercase">
          {q.trim() || status
            ? "Không tìm thấy tranh chấp phù hợp."
            : "Chưa có tranh chấp."}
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
              <StatusBadge value={item.status} domain="dispute" />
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
              <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
            </Link>
          </article>
        ))}
      </div>
      <AdminPagination
        {...meta}
        disabled={loading}
        onPageChange={(nextPage) => void load(nextPage)}
      />
      <Toast message={message} type="error" />
    </div>
  );
}
