"use client";

import { useEffect, useState } from "react";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { Eye, ListChecks, X } from "lucide-react";
import {
  AdminFilterField,
  AdminListToolbar,
} from "@/components/admin/admin-list-toolbar";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { getUserFacingErrorMessage } from "@/lib/api";
import type { AuditLog } from "@/types/admin";

const actionLabels: Record<string, string> = {
  PRODUCT_APPROVED: "Duyệt sản phẩm",
  PRODUCT_REJECTED: "Từ chối sản phẩm",
  PAYOUT_APPROVED: "Duyệt rút tiền",
  SELLER_REVENUE_RELEASED: "Duyệt tiền người bán",
  USER_BANNED: "Khóa người dùng",
  "admin.product.approve": "Duyệt sản phẩm",
  "admin.product.reject": "Từ chối sản phẩm",
  "admin.product.hide": "Ẩn sản phẩm",
  "admin.product.show": "Hiện sản phẩm",
  "admin.product.delete": "Xóa sản phẩm",
  "admin.category.create": "Tạo danh mục",
  "admin.category.update": "Cập nhật danh mục",
  "admin.category.delete": "Xóa danh mục",
  "admin.user.status": "Cập nhật trạng thái người dùng",
  "admin.user.role": "Cập nhật vai trò người dùng",
  "admin.review.hide": "Ẩn đánh giá",
  "admin.review.show": "Hiện đánh giá",
  "admin.review.delete": "Xóa đánh giá",
  "admin.payout.approve": "Duyệt rút tiền",
  "admin.payout.paid": "Đánh dấu đã trả tiền",
  "admin.payout.reject": "Từ chối rút tiền",
  "admin.dispute.resolved": "Giải quyết tranh chấp",
  "admin.dispute.rejected": "Từ chối tranh chấp",
  "admin.dispute.cancelled": "Hủy tranh chấp",
  "admin.dispute.in_review": "Tạo tranh chấp",
  "admin.wallet_transaction.release": "Duyệt giao dịch người bán",
  "admin.wallet_transaction.hold": "Giữ giao dịch người bán",
  "platform.commission.applied": "Áp dụng phí nền tảng",
  "seller.payout.create": "Tạo yêu cầu rút tiền",
  "admin.announcement.update": "Cập nhật thông báo",
  "admin.announcement.create": "Tạo thông báo",
  "admin.announcement.delete": "Xóa thông báo",
  "admin.announcement.toggle": "Bật/tắt thông báo",
  ORDER_MANUAL_APPROVED: "Duyệt thủ công đơn hàng",
};

const entityLabels: Record<string, string> = {
  product: "Sản phẩm",
  user: "Người dùng",
  category: "Danh mục",
  review: "Đánh giá",
  report: "Báo cáo",
  dispute: "Tranh chấp",
  payout: "Rút tiền",
  seller_transaction: "Giao dịch người bán",
  payout_request: "Yêu cầu rút tiền",
  order: "Đơn hàng",
  announcement: "Thông báo",
};

const actorRoleLabels: Record<string, string> = {
  admin: "Quản trị viên",
  seller: "Người bán",
  user: "Người dùng",
};

type Filters = {
  q: string;
  action: string;
  entityType: string;
  fromDate: string;
  toDate: string;
};

const initialFilters: Filters = {
  q: "",
  action: "",
  entityType: "",
  fromDate: "",
  toDate: "",
};

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatAction(value: string) {
  return actionLabels[value] ?? "Hoạt động khác";
}

function formatEntity(value: string) {
  return entityLabels[value] ?? "Nội dung khác";
}

function formatActorRole(value?: string | null) {
  return value ? (actorRoleLabels[value.toLowerCase()] ?? "Vai trò khác") : "-";
}

function formatMetadata(value: unknown) {
  if (value === null || value === undefined) return "{}";
  if (typeof value === "string") {
    try {
      return JSON.stringify(JSON.parse(value), null, 2);
    } catch {
      return value;
    }
  }
  return JSON.stringify(value, null, 2);
}

export default function AdminAuditLogsPage() {
  const [items, setItems] = useState<AuditLog[]>([]);
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [appliedFilters, setAppliedFilters] = useState<Filters>(initialFilters);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  async function load(nextPage = meta.page, nextFilters = appliedFilters) {
    try {
      setLoading(true);
      const result = await adminApi.auditLogs({
        ...nextFilters,
        page: nextPage,
        limit: 20,
      });
      setItems(result.items);
      setMeta(pageMeta(result));
    } catch (error) {
      setMessage(
        getUserFacingErrorMessage(error, "Không thể tải nhật ký hệ thống."),
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(1, initialFilters);
  }, []);

  function updateFilter(key: keyof Filters, value: string) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function submitFilters(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAppliedFilters(filters);
    void load(1, filters);
  }

  function clearFilters() {
    setFilters(initialFilters);
    setAppliedFilters(initialFilters);
    void load(1, initialFilters);
  }

  async function openDetail(id: string) {
    try {
      setDetailLoading(true);
      setSelectedLog(await adminApi.auditLogDetail(id));
    } catch (error) {
      setMessage(
        getUserFacingErrorMessage(error, "Không thể tải chi tiết nhật ký."),
      );
    } finally {
      setDetailLoading(false);
    }
  }

  return (
    <div>
      <AdminPageHeader
        title="Nhật ký hệ thống"
        description="Theo dõi các hành động quan trọng trong hệ thống."
        toolbar={
          <AdminListToolbar
            onSubmit={submitFilters}
            onReset={clearFilters}
            canReset={Object.values(filters).some(Boolean)}
            loading={loading}
            submitLabel="Tìm kiếm"
          >
            <AdminFilterField label="Tìm kiếm">
              <Input
                value={filters.q}
                onChange={(event) => updateFilter("q", event.target.value)}
                placeholder="Email, mã nội dung hoặc địa chỉ IP..."
                aria-label="Tìm nhật ký"
              />
            </AdminFilterField>
            <AdminFilterField label="Hành động">
              <Input
                value={filters.action}
                onChange={(event) => updateFilter("action", event.target.value)}
                placeholder="Hành động"
                aria-label="Lọc hành động"
              />
            </AdminFilterField>
            <AdminFilterField label="Nội dung liên quan">
              <Input
                value={filters.entityType}
                onChange={(event) =>
                  updateFilter("entityType", event.target.value)
                }
                placeholder="Loại nội dung"
                aria-label="Lọc loại đối tượng"
              />
            </AdminFilterField>
            <AdminFilterField label="Từ ngày">
              <Input
                type="date"
                value={filters.fromDate}
                onChange={(event) =>
                  updateFilter("fromDate", event.target.value)
                }
                aria-label="Ngày bắt đầu"
              />
            </AdminFilterField>
            <AdminFilterField label="Đến ngày">
              <Input
                type="date"
                value={filters.toDate}
                onChange={(event) => updateFilter("toDate", event.target.value)}
                aria-label="Ngày kết thúc"
              />
            </AdminFilterField>
          </AdminListToolbar>
        }
      />

      <section className="neo-card bg-white p-4">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] text-left">
            <colgroup>
              <col className="w-[170px]" />
              <col className="w-[230px]" />
              <col className="w-[120px]" />
              <col className="w-[220px]" />
              <col className="w-[220px]" />
              <col className="w-[150px]" />
              <col className="w-[140px]" />
            </colgroup>
            <thead>
              <tr className="border-b-2 border-black">
                <th className="p-3 font-black uppercase">Thời gian</th>
                <th className="p-3 font-black uppercase">Người thực hiện</th>
                <th className="p-3 font-black uppercase">Vai trò</th>
                <th className="p-3 font-black uppercase">Hành động</th>
                <th className="p-3 font-black uppercase">Nội dung liên quan</th>
                <th className="p-3 font-black uppercase">IP</th>
                <th className="p-3 text-right font-black uppercase">
                  Chi tiết
                </th>
              </tr>
            </thead>
            <tbody>
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-4">
                    <AdminLoadingState label="ĐANG TẢI NHẬT KÝ..." />
                  </td>
                </tr>
              ) : null}
              {items.map((item) => (
                <tr
                  key={item.id}
                  className="border-b-2 border-black last:border-b-0"
                >
                  <td className="p-3 font-bold">
                    {formatDateTime(item.createdAt)}
                  </td>
                  <td className="min-w-0 p-3">
                    <p
                      className="truncate font-black"
                      title={item.actorEmail ?? item.actor?.email ?? "-"}
                    >
                      {item.actorEmail ?? item.actor?.email ?? "-"}
                    </p>
                    <p className="truncate text-xs font-semibold text-muted">
                      {item.actorId ?? "-"}
                    </p>
                  </td>
                  <td className="p-3">
                    {item.actorRole ? (
                      <StatusBadge
                        value={String(item.actorRole)}
                        domain="role"
                      />
                    ) : (
                      <span className="font-bold text-muted">-</span>
                    )}
                  </td>
                  <td className="min-w-0 p-3">
                    <span
                      className="block truncate font-bold"
                      title={item.action}
                    >
                      {formatAction(item.action)}
                    </span>
                  </td>
                  <td className="min-w-0 p-3">
                    <p className="truncate font-bold" title={item.entityType}>
                      {formatEntity(item.entityType)}
                    </p>
                    <p
                      className="truncate text-xs font-semibold text-muted"
                      title={item.entityId ?? ""}
                    >
                      {item.entityId ?? "-"}
                    </p>
                  </td>
                  <td
                    className="truncate p-3 font-semibold"
                    title={item.ipAddress ?? ""}
                  >
                    {item.ipAddress ?? "-"}
                  </td>
                  <td className="p-3 text-right">
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-10"
                      disabled={detailLoading}
                      onClick={() => void openDetail(item.id)}
                    >
                      <Eye aria-hidden="true" className="h-4 w-4" />
                      Xem
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!items.length && !loading ? (
          <div className="grid place-items-center p-8 text-center">
            <ListChecks aria-hidden="true" className="mb-3 h-10 w-10" />
            <p className="font-black uppercase text-muted">
              Chưa có nhật ký hệ thống.
            </p>
          </div>
        ) : null}

        {loading && items.length > 0 ? (
          <p
            className="mt-3 text-sm font-black uppercase text-muted"
            role="status"
          >
            Đang cập nhật nhật ký hệ thống...
          </p>
        ) : null}
        <AdminPagination
          {...meta}
          disabled={loading}
          onPageChange={(page) => load(page)}
        />
      </section>

      {selectedLog ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-hidden border-2 border-black bg-white shadow-brutal-lg">
            <div className="flex items-center justify-between gap-4 border-b-2 border-black bg-paper p-4">
              <h2 className="text-xl font-black uppercase text-black">
                Chi tiết nhật ký
              </h2>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="grid h-10 w-10 place-items-center border-2 border-black bg-white shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-punch"
                aria-label="Đóng"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>
            <div className="max-h-[calc(90vh-76px)] overflow-y-auto p-5">
              <div className="grid gap-3 md:grid-cols-2">
                <Detail label="ID log" value={selectedLog.id} />
                <Detail
                  label="Người thực hiện"
                  value={
                    selectedLog.actorEmail ?? selectedLog.actor?.email ?? "-"
                  }
                />
                <Detail
                  label="Quyền hạn"
                  value={formatActorRole(
                    selectedLog.actorRole ?? selectedLog.actor?.role,
                  )}
                />
                <Detail
                  label="Hành động"
                  value={formatAction(selectedLog.action)}
                  title={selectedLog.action}
                />
                <Detail
                  label="Loại nội dung"
                  value={formatEntity(selectedLog.entityType)}
                  title={selectedLog.entityType}
                />
                <Detail
                  label="Mã nội dung"
                  value={selectedLog.entityId ?? "-"}
                />
                <Detail
                  label="Địa chỉ IP"
                  value={selectedLog.ipAddress ?? "-"}
                />
                <Detail
                  label="Thời gian"
                  value={formatDateTime(selectedLog.createdAt)}
                />
              </div>
              <div className="mt-4">
                <Detail
                  label="Trình duyệt và thiết bị"
                  value={selectedLog.userAgent ?? "-"}
                />
              </div>
              <div className="mt-4">
                <p className="text-xs font-black uppercase text-muted">
                  Dữ liệu bổ sung
                </p>
                <pre className="mt-2 max-h-[360px] overflow-auto whitespace-pre-wrap break-words border-2 border-black bg-paper p-4 text-xs font-bold leading-6 shadow-brutal-sm">
                  {formatMetadata(selectedLog.metadata)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <Toast message={message} type="error" />
    </div>
  );
}

function Detail({
  label,
  value,
  title,
}: {
  label: string;
  value: string;
  title?: string;
}) {
  return (
    <div className="min-w-0 border-2 border-black bg-white p-3 shadow-brutal-sm">
      <p className="text-xs font-black uppercase text-muted">{label}</p>
      <p
        className="mt-1 break-words font-bold text-black"
        title={title ?? value}
      >
        {value}
      </p>
    </div>
  );
}
