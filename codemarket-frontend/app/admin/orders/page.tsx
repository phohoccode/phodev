"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { formatCurrency } from "@/lib/utils";
import type { AdminOrder } from "@/types/admin";

export default function AdminOrdersPage() {
  const [items, setItems] = useState<AdminOrder[]>([]);
  const [status, setStatus] = useState("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error">("error");
  const [selectedOrder, setSelectedOrder] = useState<AdminOrder | null>(null);
  const [approving, setApproving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filtering, setFiltering] = useState(false);
  const [loadError, setLoadError] = useState("");

  const load = useCallback(
    async (nextPage = 1, options?: { filtering?: boolean }) => {
      if (options?.filtering) {
        setFiltering(true);
      } else {
        setLoading(true);
      }
      setLoadError("");
      try {
        const result = await adminApi.orders({ status, page: nextPage });
        setItems(result.items);
        setMeta(pageMeta(result));
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Không thể tải đơn hàng";
        setLoadError(errorMessage);
        setMessageType("error");
        setMessage(errorMessage);
      } finally {
        setLoading(false);
        setFiltering(false);
      }
    },
    [status],
  );

  useEffect(() => {
    void load(1);
  }, [load]);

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
        error instanceof Error
          ? error.message
          : "Không thể duyệt thủ công đơn hàng",
      );
    } finally {
      setApproving(false);
    }
  }

  const isBusy = loading || filtering;

  return (
    <div>
      <div className="neo-panel mb-6 bg-acid p-6">
        <h1 className="neo-page-title">Đơn hàng</h1>
        <div className="mt-4 flex gap-3">
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="neo-select max-w-xs"
            disabled={isBusy}
          >
            <option value="">Tất cả</option>
            <option value="pending">Chờ xử lý</option>
            <option value="paid">Đã thanh toán</option>
            <option value="cancelled">Đã hủy</option>
            <option value="refunded">Đã hoàn tiền</option>
          </select>
          <Button
            type="button"
            variant="pink"
            disabled={isBusy}
            onClick={() => load(1, { filtering: true })}
          >
            {filtering ? "Đang lọc..." : "Lọc"}
          </Button>
        </div>
      </div>

      {isBusy ? (
        <AdminLoadingState label="ĐANG TẢI ĐƠN HÀNG..." />
      ) : loadError ? (
        <div className="neo-card bg-white p-6">
          <p className="font-black uppercase text-black">
            Không thể tải đơn hàng. Vui lòng thử lại.
          </p>
          <Button
            type="button"
            variant="yellow"
            className="mt-4"
            onClick={() => load(meta.page)}
          >
            Thử lại
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div className="neo-card bg-white p-6">
          <p className="font-black uppercase text-black">
            Chưa có đơn hàng nào.
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {items.map((order) => (
            <article key={order.id} className="neo-card bg-white p-5">
              <div className="flex flex-col gap-4 border-b-2 border-black pb-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="break-words font-black uppercase">
                    {order.orderNumber}
                  </p>
                  <p className="break-all text-sm font-semibold text-muted">
                    {order.user?.email}
                  </p>
                </div>
                <StatusBadge value={order.status} />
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
                <div className="mt-4">
                  <Button
                    type="button"
                    variant="yellow"
                    onClick={() => setSelectedOrder(order)}
                  >
                    Duyệt thủ công
                  </Button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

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
