"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import {
  AdminFilterField,
  AdminListToolbar,
  adminFilterControlClassName,
} from "@/components/admin/admin-list-toolbar";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { ActionMenu } from "@/components/ui/action-menu";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ConfirmationSummary } from "@/components/ui/confirmation-summary";
import { Toast } from "@/components/ui/toast";
import { Input } from "@/components/ui/input";
import { adminApi } from "@/lib/admin";
import { getUserFacingErrorMessage } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import type { AdminOrder } from "@/types/admin";

export default function AdminOrdersPage() {
  const [items, setItems] = useState<AdminOrder[]>([]);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const appliedQRef = useRef("");
  const appliedStatusRef = useRef("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error">("error");
  const [selectedOrder, setSelectedOrder] = useState<AdminOrder | null>(null);
  const [orderToCancel, setOrderToCancel] = useState<AdminOrder | null>(null);
  const [approving, setApproving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filtering, setFiltering] = useState(false);
  const [loadError, setLoadError] = useState("");

  const load = useCallback(
    async (
      nextPage = 1,
      options?: { filtering?: boolean; q?: string; status?: string },
    ) => {
      if (options?.filtering) {
        setFiltering(true);
      } else {
        setLoading(true);
      }
      setLoadError("");
      try {
        const result = await adminApi.orders({
          q: options?.q ?? appliedQRef.current,
          status: options?.status ?? appliedStatusRef.current,
          page: nextPage,
        });
        setItems(result.items);
        setMeta(pageMeta(result));
      } catch (error) {
        const errorMessage = getUserFacingErrorMessage(
          error,
          "Không thể tải đơn hàng.",
        );
        setLoadError(errorMessage);
        setMessageType("error");
        setMessage(errorMessage);
      } finally {
        setLoading(false);
        setFiltering(false);
      }
    },
    [],
  );

  useEffect(() => {
    void load(1, { q: "", status: "" });
    // The initial request must not rerun on every draft filter edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function approveSelectedOrder() {
    if (!selectedOrder) return;
    setApproving(true);
    try {
      await adminApi.manualApproveOrder(
        selectedOrder.id,
        "Đã kiểm tra giao dịch QR thành công.",
      );
      setMessageType("success");
      setMessage("Đã duyệt thủ công đơn hàng thành công.");
      setSelectedOrder(null);
      await load(meta.page);
    } catch (error) {
      setMessageType("error");
      setMessage(
        getUserFacingErrorMessage(error, "Không thể duyệt thủ công đơn hàng."),
      );
    } finally {
      setApproving(false);
    }
  }

  async function cancelSelectedOrder() {
    if (!orderToCancel) return;
    setApproving(true);
    try {
      await adminApi.cancelOrder(orderToCancel.id);
      setMessageType("success");
      setMessage("Đã hủy đơn hàng chưa thanh toán.");
      setOrderToCancel(null);
      await load(meta.page);
    } catch (error) {
      setMessageType("error");
      setMessage(
        getUserFacingErrorMessage(error, "Không thể hủy đơn hàng."),
      );
    } finally {
      setApproving(false);
    }
  }

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    appliedQRef.current = q.trim();
    appliedStatusRef.current = status;
    void load(1, {
      filtering: true,
      q: appliedQRef.current,
      status: appliedStatusRef.current,
    });
  }

  function resetFilters() {
    setQ("");
    setStatus("");
    appliedQRef.current = "";
    appliedStatusRef.current = "";
    void load(1, { filtering: true, q: "", status: "" });
  }

  const isBusy = loading || filtering;

  return (
    <div>
      <AdminPageHeader
        title="Quản lý đơn hàng"
        description="Xem, lọc và quản lý các đơn hàng của người dùng."
        toolbar={
          <AdminListToolbar
            onSubmit={submitFilters}
            onReset={resetFilters}
            canReset={Boolean(q.trim() || status)}
            loading={isBusy}
          >
            <AdminFilterField
              label="Tìm kiếm"
              className="min-w-0 flex-1 basis-full"
            >
              <Input
                value={q}
                onChange={(event) => setQ(event.target.value)}
                placeholder="Mã đơn, email, sản phẩm..."
                aria-label="Tìm đơn hàng"
              />
            </AdminFilterField>
            <AdminFilterField label="Trạng thái">
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value)}
                className={adminFilterControlClassName}
                aria-label="Lọc trạng thái đơn hàng"
              >
                <option value="">Tất cả trạng thái</option>
                <option value="pending">Chờ xử lý</option>
                <option value="paid">Đã thanh toán</option>
                <option value="cancelled">Đã hủy</option>
                <option value="refunded">Đã hoàn tiền</option>
              </select>
            </AdminFilterField>
          </AdminListToolbar>
        }
      />
      {(loading || filtering) && items.length === 0 && !loadError ? (
        <AdminLoadingState label="ĐANG TẢI ĐƠN HÀNG..." />
      ) : loadError && items.length === 0 ? (
        <AdminErrorState
          message="Không thể tải đơn hàng. Vui lòng thử lại."
          onRetry={() => load(meta.page)}
        />
      ) : !loading && !filtering && items.length === 0 ? (
        <AdminEmptyState
          title={
            q.trim() || status
              ? "Không tìm thấy kết quả phù hợp."
              : "Chưa có đơn hàng nào."
          }
        />
      ) : (
        <div className="grid gap-4">
          {items.map((order) => (
            <article key={order.id} className="neo-card bg-white p-5">
              <div className="flex flex-col gap-4 border-b-2 border-black pb-3 sm:flex-row items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="break-words font-black uppercase">
                    {order.orderNumber}
                  </p>
                  <p className="break-all text-sm font-semibold text-muted">
                    {order.user?.email}
                  </p>
                </div>
                <StatusBadge value={order.status} domain="order" />
              </div>

              <p className="mt-4 font-black">
                Tổng cộng: {formatCurrency(order.total)}
              </p>
              <div className="mt-3 grid gap-2 text-sm font-bold text-muted sm:grid-cols-2">
                <p>
                  Tạo lúc:{" "}
                  <span className="text-black">
                    {formatDateTime(order.createdAt)}
                  </span>
                </p>
                <p>
                  Thanh toán:{" "}
                  <span className="text-black">
                    {order.paidAt
                      ? formatDateTime(order.paidAt)
                      : "Chưa thanh toán"}
                  </span>
                </p>
              </div>

              {order.status === "pending" && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="yellow"
                    onClick={() => setSelectedOrder(order)}
                  >
                    <CheckCircle2
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0"
                    />
                    Duyệt thủ công
                  </Button>
                  <ActionMenu
                    label={`Thao tác khác cho đơn ${order.orderNumber}`}
                    items={[
                      {
                        key: "cancel",
                        label: "Hủy đơn chưa thanh toán",
                        icon: (
                          <XCircle aria-hidden="true" className="h-4 w-4" />
                        ),
                        destructive: true,
                        onSelect: () => setOrderToCancel(order),
                      },
                    ]}
                  />
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {loadError && items.length > 0 ? (
        <AdminErrorState
          message="Không thể cập nhật danh sách đơn hàng. Vui lòng thử lại."
          onRetry={() => load(meta.page)}
        />
      ) : null}
      {isBusy && items.length > 0 ? (
        <p
          className="mt-3 text-sm font-black uppercase text-muted"
          role="status"
        >
          Đang cập nhật danh sách đơn hàng...
        </p>
      ) : null}
      {!isBusy && !loadError && items.length > 0 ? (
        <AdminPagination {...meta} onPageChange={load} />
      ) : null}
      <ConfirmDialog
        open={!!selectedOrder}
        title="Duyệt thủ công đơn hàng"
        description="Bạn chắc chắn muốn duyệt thủ công đơn hàng này? Chỉ thực hiện nếu bạn đã xác minh người mua đã chuyển khoản thành công qua QR hoặc cổng thanh toán."
        confirmText="Xác nhận"
        cancelText="Hủy"
        loading={approving}
        onConfirm={approveSelectedOrder}
        onClose={() => {
          if (!approving) setSelectedOrder(null);
        }}
      >
        {selectedOrder ? (
          <ConfirmationSummary
            items={[
              { label: "Mã đơn hàng", value: selectedOrder.orderNumber },
              { label: "Người mua", value: selectedOrder.user?.email ?? "-" },
              { label: "Số tiền", value: formatCurrency(selectedOrder.total) },
              { label: "Trạng thái thanh toán", value: "Chờ thanh toán" },
            ]}
            consequence="Chỉ duyệt khi bạn đã xác minh giao dịch thanh toán thành công."
          />
        ) : null}
      </ConfirmDialog>
      <ConfirmDialog
        open={!!orderToCancel}
        title="Hủy đơn hàng chưa thanh toán"
        description="Các đơn hàng đang chờ thanh toán sẽ bị hủy và mã giảm giá đã giữ sẽ được hoàn lại. Các đơn hàng đã thanh toán sẽ không bị ảnh hưởng."
        confirmText="Hủy đơn hàng"
        cancelText="Giữ đơn"
        variant="danger"
        loading={approving}
        onConfirm={cancelSelectedOrder}
        onClose={() => {
          if (!approving) setOrderToCancel(null);
        }}
      />
      <Toast message={message} type={messageType} />
    </div>
  );
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(new Date(value))
    .replace(",", "");
}
