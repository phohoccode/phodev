"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import {
  AdminFilterField,
  AdminListToolbar,
  adminFilterControlClassName,
} from "@/components/admin/admin-list-toolbar";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import {
  chatReportStatusLabels,
  displayChatUserName,
  TimeText,
} from "@/components/admin/chat-report-shared";
import { StatusBadge } from "@/components/admin/status-badge";
import { buttonClassName } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { getUserFacingErrorMessage } from "@/lib/api";
import type { AdminChatReport, AdminChatReportStatus } from "@/types/admin";

type Filters = {
  q: string;
  status: AdminChatReportStatus | "";
  sortOrder: "asc" | "desc";
};

const initialFilters: Filters = {
  q: "",
  status: "",
  sortOrder: "desc",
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
      sortOrder,
    } satisfies Filters,
  };
}

function buildQuery(filters: Filters, page: number) {
  const params = new URLSearchParams();
  if (page > 1) params.set("page", String(page));
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (filters.status) params.set("status", filters.status);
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
      setMeta(pageMeta(result));
    } catch (error) {
      showToast(
        getUserFacingErrorMessage(error, "Không thể tải báo cáo tin nhắn."),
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
      <AdminPageHeader
        title="Báo cáo tin nhắn"
        description="Quản trị viên chỉ xem nội dung trò chuyện khi cuộc trò chuyện đã có báo cáo."
        compact
        toolbar={
          <AdminListToolbar
            onSubmit={submitFilters}
            onReset={clearFilters}
            canReset={Boolean(
              filters.q || filters.status || filters.sortOrder !== "desc",
            )}
            loading={loading}
            submitLabel="Lọc"
          >
            <AdminFilterField
              label="Tìm kiếm"
              className="min-w-0 flex-1 basis-full"
            >
              <Input
                value={filters.q}
                onChange={(event) => updateFilter("q", event.target.value)}
                placeholder="Người mua, người bán, email, sản phẩm..."
                aria-label="Tìm báo cáo tin nhắn"
              />
            </AdminFilterField>
            <AdminFilterField label="Trạng thái">
              <select
                value={filters.status}
                onChange={(event) => updateFilter("status", event.target.value)}
                className={adminFilterControlClassName}
                aria-label="Lọc trạng thái báo cáo tin nhắn"
              >
                <option value="">Tất cả trạng thái</option>
                <option value="OPEN">Đang chờ xử lý</option>
                <option value="PROCESSING">Đang xử lý</option>
                <option value="RESOLVED">Đã giải quyết</option>
                <option value="REJECTED">Bị từ chối</option>
              </select>
            </AdminFilterField>
            <AdminFilterField label="Sắp xếp" className="lg:max-w-56">
              <select
                value={filters.sortOrder}
                onChange={(event) =>
                  updateFilter("sortOrder", event.target.value)
                }
                className={adminFilterControlClassName}
                aria-label="Sắp xếp báo cáo tin nhắn"
              >
                <option value="desc">Mới nhất</option>
                <option value="asc">Cũ nhất</option>
              </select>
            </AdminFilterField>
          </AdminListToolbar>
        }
      />

      <section className="neo-card bg-white p-4">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1180px]  text-left">
            <colgroup>
              <col className="w-[120px]" />
              <col className="w-[190px]" />
              <col className="w-[190px]" />
              <col className="w-[200px]" />
              <col className="w-[240px]" />
              <col className="w-[150px]" />
              <col className="w-[160px]" />
              <col className="w-[136px]" />
            </colgroup>
            <thead>
              <tr className="border-b-2 border-black">
                <th className="whitespace-normal p-3 font-black uppercase leading-tight">
                  ID
                </th>
                <th className="whitespace-normal p-3 font-black uppercase leading-tight">
                  Người báo cáo
                </th>
                <th className="whitespace-normal p-3 font-black uppercase leading-tight">
                  Người bị báo cáo
                </th>
                <th className="whitespace-normal p-3 font-black uppercase leading-tight">
                  Sản phẩm
                </th>
                <th className="whitespace-normal p-3 font-black uppercase leading-tight">
                  Lý do
                </th>
                <th className="whitespace-normal p-3 font-black uppercase leading-tight">
                  Trạng thái
                </th>
                <th className="whitespace-normal p-3 font-black uppercase leading-tight">
                  Ngày tạo
                </th>
                <th className="whitespace-normal p-3 text-right font-black uppercase leading-tight">
                  Chi tiết
                </th>
              </tr>
            </thead>
            <tbody>
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-4">
                    <AdminLoadingState label="ĐANG TẢI BÁO CÁO TIN NHẮN..." />
                  </td>
                </tr>
              ) : null}
              {!loading && items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-0">
                    <div className="grid min-h-32 place-items-center p-6 text-center">
                      <p className="font-black uppercase text-black">
                        Chưa có báo cáo tin nhắn.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : null}
              {items.map((item) => {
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
                        domain="chat_report"
                        label={
                          chatReportStatusLabels[item.status] ??
                          "Không xác định"
                        }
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
                        <ArrowRight
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0"
                        />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {loading && items.length > 0 ? (
          <p
            className="mt-3 text-sm font-black uppercase text-muted"
            role="status"
          >
            Đang cập nhật báo cáo tin nhắn...
          </p>
        ) : null}
        <AdminPagination
          {...meta}
          disabled={loading}
          onPageChange={handlePageChange}
        />
      </section>

      <Toast message={toast} type={toastType} />
    </div>
  );
}
