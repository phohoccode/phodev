"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { MessageSquareWarning, Search } from "lucide-react";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { AdminStatCard } from "@/components/admin/admin-stat-card";
import {
  chatReportStatusLabels,
  displayChatUserName,
  TimeText,
} from "@/components/admin/chat-report-shared";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button, buttonClassName } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import type {
  AdminChatReport,
  AdminChatReportStats,
  AdminChatReportStatus,
} from "@/types/admin";

type Filters = {
  q: string;
  status: AdminChatReportStatus | "";
  fromDate: string;
  toDate: string;
  sortOrder: "asc" | "desc";
};

const initialFilters: Filters = {
  q: "",
  status: "",
  fromDate: "",
  toDate: "",
  sortOrder: "desc",
};

const emptyStats: AdminChatReportStats = {
  total: 0,
  open: 0,
  processing: 0,
  resolved: 0,
  rejected: 0,
};

function isReportStatus(value: string): value is AdminChatReportStatus {
  return ["OPEN", "PROCESSING", "RESOLVED", "REJECTED"].includes(value);
}

function parseFilters(params: URLSearchParams) {
  const status = params.get("status") ?? "";
  const sortOrder = params.get("sortOrder") === "asc" ? "asc" : "desc";
  const page = Math.max(Number(params.get("page") ?? "1") || 1, 1);

  return {
    page,
    filters: {
      q: params.get("q") ?? "",
      status: isReportStatus(status) ? status : "",
      fromDate: params.get("fromDate") ?? "",
      toDate: params.get("toDate") ?? "",
      sortOrder,
    } satisfies Filters,
  };
}

function buildQuery(filters: Filters, page: number) {
  const params = new URLSearchParams();
  if (page > 1) params.set("page", String(page));
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (filters.status) params.set("status", filters.status);
  if (filters.fromDate) params.set("fromDate", filters.fromDate);
  if (filters.toDate) params.set("toDate", filters.toDate);
  if (filters.sortOrder !== "desc") params.set("sortOrder", filters.sortOrder);
  const value = params.toString();
  return value ? `?${value}` : "";
}

export default function AdminChatReportsPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchKey = searchParams.toString();
  const parsedQuery = useMemo(
    () => parseFilters(new URLSearchParams(searchKey)),
    [searchKey],
  );

  const [items, setItems] = useState<AdminChatReport[]>([]);
  const [stats, setStats] = useState<AdminChatReportStats>(emptyStats);
  const [filters, setFilters] = useState<Filters>(parsedQuery.filters);
  const [appliedFilters, setAppliedFilters] = useState<Filters>(
    parsedQuery.filters,
  );
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  async function load(nextPage: number, nextFilters: Filters) {
    try {
      setLoading(true);
      const result = await adminApi.chatReports({
        ...nextFilters,
        page: nextPage,
        limit: 20,
      });
      setItems(result.items);
      setStats(result.stats);
      setMeta(pageMeta(result));
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Không thể tải báo cáo chat.",
        "error",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setFilters(parsedQuery.filters);
    setAppliedFilters(parsedQuery.filters);
    void load(parsedQuery.page, parsedQuery.filters);
  }, [parsedQuery.page, parsedQuery.filters, searchKey]);

  useEffect(() => {
    if (loading) return;
    const key = `admin-chat-reports-scroll:${searchKey}`;
    const stored = window.sessionStorage.getItem(key);
    if (!stored) return;
    window.sessionStorage.removeItem(key);
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: Number(stored) || 0 });
    });
  }, [loading, searchKey]);

  function showToast(message: string, type: "success" | "error" = "success") {
    setToastType(type);
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  }

  function updateFilter(key: keyof Filters, value: string) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function navigateWithFilters(nextFilters: Filters, page = 1) {
    router.push(`${pathname}${buildQuery(nextFilters, page)}`);
  }

  function submitFilters(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigateWithFilters(filters, 1);
  }

  function clearFilters() {
    setFilters(initialFilters);
    navigateWithFilters(initialFilters, 1);
  }

  function handlePageChange(page: number) {
    navigateWithFilters(appliedFilters, page);
  }

  function saveListScroll() {
    window.sessionStorage.setItem(
      `admin-chat-reports-scroll:${searchKey}`,
      String(window.scrollY),
    );
  }

  function reportDetailHref(id: string) {
    const from = `${pathname}${searchKey ? `?${searchKey}` : ""}`;
    return `/admin/chat-reports/${id}?from=${encodeURIComponent(from)}`;
  }

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
            <MessageSquareWarning aria-hidden="true" className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-black uppercase text-black">Quản trị</p>
            <h1 className="neo-page-title">Báo cáo chat</h1>
          </div>
        </div>
        <p className="mt-3 max-w-3xl text-sm font-bold leading-6 text-muted">
          Admin chỉ xem nội dung trò chuyện khi cuộc trò chuyện đã có báo cáo.
        </p>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <AdminStatCard label="Tổng báo cáo" value={stats.total} />
        <AdminStatCard label="Chờ xử lý" value={stats.open} tone="yellow" />
        <AdminStatCard
          label="Đang xử lý"
          value={stats.processing}
          tone="blue"
        />
        <AdminStatCard
          label="Đã giải quyết"
          value={stats.resolved}
          tone="green"
        />
        <AdminStatCard label="Đã từ chối" value={stats.rejected} tone="pink" />
      </div>

      <form onSubmit={submitFilters} className="neo-card mb-6 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-5">
          <Input
            value={filters.q}
            onChange={(event) => updateFilter("q", event.target.value)}
            placeholder="Tìm buyer, seller, email, sản phẩm, ID chat"
          />
          <select
            value={filters.status}
            onChange={(event) => updateFilter("status", event.target.value)}
            className="border-2 border-black bg-white px-3 py-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="OPEN">Chờ xử lý</option>
            <option value="PROCESSING">Đang xử lý</option>
            <option value="RESOLVED">Đã giải quyết</option>
            <option value="REJECTED">Đã từ chối</option>
          </select>
          <Input
            type="date"
            value={filters.fromDate}
            onChange={(event) => updateFilter("fromDate", event.target.value)}
            aria-label="Ngày bắt đầu"
          />
          <Input
            type="date"
            value={filters.toDate}
            onChange={(event) => updateFilter("toDate", event.target.value)}
            aria-label="Ngày kết thúc"
          />
          <select
            value={filters.sortOrder}
            onChange={(event) => updateFilter("sortOrder", event.target.value)}
            className="border-2 border-black bg-white px-3 py-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
          >
            <option value="desc">Mới nhất</option>
            <option value="asc">Cũ nhất</option>
          </select>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button type="submit" variant="yellow" disabled={loading}>
            <Search aria-hidden="true" className="h-5 w-5" />
            {loading ? "Đang lọc..." : "Tìm kiếm"}
          </Button>
          <Button type="button" variant="secondary" onClick={clearFilters}>
            Xóa lọc
          </Button>
        </div>
      </form>

      <section className="neo-card bg-white p-4">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] table-fixed text-left">
            <colgroup>
              <col className="w-[160px]" />
              <col className="w-[210px]" />
              <col className="w-[210px]" />
              <col className="w-[220px]" />
              <col className="w-[220px]" />
              <col className="w-[170px]" />
              <col className="w-[170px]" />
              <col className="w-[140px]" />
            </colgroup>
            <thead>
              <tr className="border-b-2 border-black">
                <th className="p-3 font-black uppercase">ID</th>
                <th className="p-3 font-black uppercase">Người báo cáo</th>
                <th className="p-3 font-black uppercase">Người bị báo cáo</th>
                <th className="p-3 font-black uppercase">Sản phẩm</th>
                <th className="p-3 font-black uppercase">Lý do</th>
                <th className="p-3 font-black uppercase">Trạng thái</th>
                <th className="p-3 font-black uppercase">Ngày tạo</th>
                <th className="p-3 text-right font-black uppercase">
                  Chi tiết
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-4">
                    <AdminLoadingState label="ĐANG TẢI BÁO CÁO CHAT..." />
                  </td>
                </tr>
              ) : null}
              {!loading
                ? items.map((item) => {
                    const reporterIsBuyer =
                      item.reporterId === item.conversation.buyerId;
                    const reportedUser = reporterIsBuyer
                      ? item.conversation.seller.user
                      : item.conversation.buyer;
                    return (
                      <tr
                        key={item.id}
                        className="border-b-2 border-black last:border-b-0"
                      >
                        <td className="truncate p-3 font-bold" title={item.id}>
                          {item.id}
                        </td>
                        <td className="min-w-0 p-3">
                          <p className="truncate font-black">
                            {displayChatUserName(item.reporter)}
                          </p>
                          <p className="truncate text-xs font-semibold text-muted">
                            {item.reporter.email}
                          </p>
                        </td>
                        <td className="min-w-0 p-3">
                          <p className="truncate font-black">
                            {displayChatUserName(reportedUser)}
                          </p>
                          <p className="truncate text-xs font-semibold text-muted">
                            {reportedUser.email}
                          </p>
                        </td>
                        <td className="truncate p-3 font-bold">
                          {item.conversation.product.title}
                        </td>
                        <td className="line-clamp-2 p-3 font-semibold">
                          {item.reason}
                        </td>
                        <td className="p-3">
                          <StatusBadge
                            value={item.status}
                            label={chatReportStatusLabels[item.status] ?? "Chưa xác định"}
                          />
                        </td>
                        <td className="p-3 font-semibold">
                          <TimeText value={item.createdAt} />
                        </td>
                        <td className="p-3 text-right">
                          <Link
                            href={reportDetailHref(item.id)}
                            onClick={saveListScroll}
                            className={buttonClassName(
                              "secondary",
                              "inline-flex h-10",
                            )}
                          >
                            Xem chi tiết
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                : null}
            </tbody>
          </table>
        </div>
        {!loading && items.length === 0 ? (
          <AdminEmptyState title="Chưa có báo cáo chat." />
        ) : null}
        <AdminPagination {...meta} onPageChange={handlePageChange} />
      </section>

      <Toast message={toast} type={toastType} />
    </div>
  );
}
