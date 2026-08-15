"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { buttonClassName } from "@/components/ui/button";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Toast } from "@/components/ui/toast";
import { VI } from "@/lib/i18n/vi";
import { orderApi } from "@/lib/commerce";
import { disputeApi } from "@/lib/marketplace";
import { formatCurrency, formatStatus } from "@/lib/utils";
import type { Order, OrderItem } from "@/types/order";
import type { DisputeReason } from "@/types/marketplace";
import { StatusBadge } from "@/components/admin/status-badge";

const disputeReasons: Array<{ value: DisputeReason; label: string }> = [
  { value: "download_failed", label: "File không tải được" },
  { value: "wrong_description", label: "File sai mô tả" },
  { value: "severe_bug", label: "Source code lỗi nghiêm trọng" },
  { value: "different_preview", label: "Sản phẩm không giống preview" },
  { value: "seller_no_support", label: "Seller không hỗ trợ" },
  { value: "other", label: "Lý do khác" },
];

export default function PurchasesPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("error");
  const [selected, setSelected] = useState<{
    order: Order;
    item: OrderItem;
  } | null>(null);
  const [reason, setReason] = useState<DisputeReason>("download_failed");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        setOrders(await orderApi.getMine());
      } catch (error) {
        setToastType("error");
        setMessage(
          error instanceof Error
            ? error.message
            : "Không thể tải lịch sử mua hàng.",
        );
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, []);

  async function submitDispute() {
    if (!selected) return;
    try {
      setSubmitting(true);
      const dispute = await disputeApi.create({
        orderId: selected.order.id,
        orderItemId: selected.item.id,
        reason,
        description,
      });
      setToastType("success");
      setMessage("Đã tạo tranh chấp.");
      setSelected(null);
      setDescription("");
      router.push(`/dashboard/disputes/${dispute.id}`);
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error ? error.message : "Không thể tạo tranh chấp.",
      );
    } finally {
      setSubmitting(false);
      window.setTimeout(() => setMessage(""), 2600);
    }
  }

  return (
    <div className="mx-auto max-w-[90rem] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">Tài khoản</p>
        <h1 className="mt-2 neo-page-title">
          Đơn mua
        </h1>
      </div>

      {loading ? (
        <div className="neo-card p-6 font-black">{VI.COMMON.LOADING}</div>
      ) : null}

      {!loading && orders.length === 0 ? (
        <div className="neo-card bg-white p-8 text-center">
          <h2 className="neo-card-title">
            {VI.EMPTY_STATES.NO_ORDERS}
          </h2>
          <Link href="/products" className={buttonClassName("yellow", "mt-5")}>
            {VI.PRODUCTS.BROWSE_PRODUCTS}
          </Link>
        </div>
      ) : null}

      <div className="grid gap-4">
        {orders.map((order) => (
          <article key={order.id} className="neo-card bg-white p-5">
            <div className="flex flex-col justify-between gap-4 border-b-2 border-black pb-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-lg font-black uppercase text-black sm:text-xl">
                  {order.orderNumber}
                </p>
                <p className="mt-1 text-sm font-semibold text-muted">
                  {new Date(order.createdAt).toLocaleString("vi-VN")}
                </p>
              </div>
              <StatusBadge value={order.status} />
            </div>
            <div className="mt-4 grid gap-3">
              {order.items.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-4 border-2 border-black bg-paper p-3 shadow-brutal-sm sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="font-black text-black">{item.productTitle}</p>
                    <p className="text-sm font-semibold text-muted">
                      x{item.quantity}
                    </p>
                    {item.couponCode ? (
                      <div className="mt-2 text-sm font-bold">
                        <p>Giá gốc: {formatCurrency(item.unitPrice)}</p>
                        <p>Mã giảm giá: {item.couponCode}</p>
                        <p>Đã giảm: -{formatCurrency(item.discountAmount)}</p>
                      </div>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-black text-black">
                      {formatCurrency(item.totalPrice)}
                    </p>
                    {order.status === "paid" ? (
                      <Button
                        type="button"
                        variant="secondary"
                        className="!h-10"
                        onClick={() => setSelected({ order, item })}
                      >
                        Tạo tranh chấp
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center justify-between">
              <p className="text-lg font-black text-black">
                Tổng cộng: {formatCurrency(order.total)}
              </p>
              {order.status === "paid" ? (
                <Link
                  href="/dashboard/downloads"
                  className={buttonClassName("secondary")}
                >
                  Tải xuống
                </Link>
              ) : null}
            </div>
          </article>
        ))}
      </div>
      <Dialog
        open={Boolean(selected)}
        title="Tạo tranh chấp"
        onClose={() => setSelected(null)}
      >
        <div className="grid gap-4">
          <p className="font-black text-black">{selected?.item.productTitle}</p>
          <select
            value={reason}
            onChange={(event) => setReason(event.target.value as DisputeReason)}
            className="border-2 border-black bg-white px-3 py-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
          >
            {disputeReasons.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={4}
            className="border-2 border-black bg-white p-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
            placeholder="Mô tả vấn đề bạn gặp phải"
          />
          <Button
            type="button"
            variant="pink"
            disabled={submitting || description.trim().length < 10}
            onClick={submitDispute}
          >
            {submitting ? "Đang gửi..." : "Gửi tranh chấp"}
          </Button>
        </div>
      </Dialog>
      <Toast message={message} type={toastType} />
    </div>
  );
}
