"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CreditCard,
  Download,
  ArrowRight,
  Loader2,
  RotateCcw,
  Send,
  ShieldAlert,
  X,
} from "lucide-react";
import { ErrorState } from "@/components/common/error-state";
import { buttonClassName } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Toast } from "@/components/ui/toast";
import { VI } from "@/lib/i18n/vi";
import { orderApi, refundApi } from "@/lib/commerce";
import { clearCheckoutAttempt } from "@/lib/checkout-attempt";
import { fallbackBanks } from "@/lib/banks";
import { disputeApi } from "@/lib/marketplace";
import { getRefundStatusLabel } from "@/lib/refund-status";
import { formatCurrency } from "@/lib/utils";
import type { Order, OrderItem } from "@/types/order";
import type { DisputeReason } from "@/types/marketplace";
import { StatusBadge } from "@/components/admin/status-badge";
import { DisputeAttachmentPicker } from "@/components/marketplace/dispute-attachment-picker";

const disputeReasons: Array<{ value: DisputeReason; label: string }> = [
  { value: "download_failed", label: "Tệp không tải được" },
  { value: "wrong_description", label: "Tệp sai mô tả" },
  { value: "severe_bug", label: "Mã nguồn có lỗi nghiêm trọng" },
  { value: "different_preview", label: "Sản phẩm không giống bản xem trước" },
  { value: "seller_no_support", label: "Người bán không hỗ trợ" },
  { value: "other", label: "Lý do khác" },
];

export default function PurchasesPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("error");
  const [disputeSelection, setDisputeSelection] = useState<{
    order: Order;
    item: OrderItem;
  } | null>(null);
  const [refundSelection, setRefundSelection] = useState<{
    order: Order;
    item: OrderItem;
  } | null>(null);
  const [orderToCancel, setOrderToCancel] = useState<Order | null>(null);
  const [reason, setReason] = useState<DisputeReason>("download_failed");
  const [description, setDescription] = useState("");
  const [disputeAttachments, setDisputeAttachments] = useState<File[]>([]);
  const [refundReason, setRefundReason] = useState("");
  const [refundBankCode, setRefundBankCode] = useState(fallbackBanks[0].code);
  const [refundAccountNumber, setRefundAccountNumber] = useState("");
  const [refundAccountName, setRefundAccountName] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    async function load() {
      setLoadError("");
      try {
        const result = await orderApi.getMinePage({ page: 1, limit: 20 });
        setOrders(result.items);
        setPage(result.page);
        setTotalPages(result.totalPages);
      } catch (error) {
        setLoadError(
          error instanceof Error
            ? error.message
            : "Không thể tải lịch sử mua hàng.",
        );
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
    if (!disputeSelection) return;
    try {
      setSubmitting(true);
      const dispute = await disputeApi.create({
        orderId: disputeSelection.order.id,
        orderItemId: disputeSelection.item.id,
        reason,
        description,
        attachments: disputeAttachments,
      });
      setToastType("success");
      setMessage("Đã tạo tranh chấp.");
      setDisputeSelection(null);
      setDescription("");
      setDisputeAttachments([]);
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

  async function cancelOrder() {
    if (!orderToCancel) return;
    try {
      setSubmitting(true);
      const result = await orderApi.cancel(orderToCancel.id);
      clearCheckoutAttempt(result.orderId);
      setOrders((current) =>
        current.map((order) =>
          order.id === result.orderId
            ? { ...order, status: result.status }
            : order,
        ),
      );
      setToastType("success");
      setMessage("Đã hủy đơn hàng và mã giảm giá có thể được sử dụng lại.");
      setOrderToCancel(null);
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error ? error.message : "Không thể hủy đơn hàng.",
      );
    } finally {
      setSubmitting(false);
      window.setTimeout(() => setMessage(""), 2600);
    }
  }

  async function submitRefund() {
    if (!refundSelection) return;
    try {
      setSubmitting(true);
      const refund = await refundApi.request({
        orderId: refundSelection.order.id,
        orderItemId: refundSelection.item.id,
        reason: refundReason,
        bankCode: refundBankCode,
        accountNumber: refundAccountNumber,
        accountName: refundAccountName,
      });
      setOrders((current) =>
        current.map((order) =>
          order.id === refund.orderId
            ? {
                ...order,
                items: order.items.map((item) =>
                  item.id === refund.orderItemId
                    ? {
                        ...item,
                        refund: {
                          id: refund.id,
                          status: refund.status,
                          source: refund.source,
                          walletStatus: refund.walletStatus,
                          reason: refund.reason,
                          amount: refund.amount,
                          requestedAt: refund.requestedAt,
                          completedAt: refund.completedAt,
                          failureReason: refund.failureReason,
                        },
                      }
                    : item,
                ),
              }
            : order,
        ),
      );
      setToastType("success");
      setMessage("Đã gửi yêu cầu hoàn tiền.");
      setRefundSelection(null);
      setRefundReason("");
      setRefundBankCode(fallbackBanks[0].code);
      setRefundAccountNumber("");
      setRefundAccountName("");
      router.push(`/dashboard/refunds/${refund.id}`);
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Không thể gửi yêu cầu hoàn tiền.",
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
        <h1 className="mt-2 neo-page-title">Đơn mua</h1>
      </div>

      {loading && orders.length === 0 ? (
        <div className="neo-card p-6 font-black">{VI.COMMON.LOADING}</div>
      ) : null}
      {loading && orders.length > 0 ? (
        <p className="mb-3 text-sm font-black uppercase text-muted" role="status">
          Đang cập nhật lịch sử mua hàng...
        </p>
      ) : null}

      {!loading && loadError ? (
        <ErrorState message="Không thể tải lịch sử mua hàng. Vui lòng thử lại." />
      ) : null}
      {!loading && !loadError && orders.length === 0 ? (
        <div className="neo-card bg-white p-8 text-center">
          <h2 className="neo-card-title">{VI.EMPTY_STATES.NO_ORDERS}</h2>
          <Link href="/products" className={buttonClassName("yellow", "mt-5")}>
            <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
            {VI.PRODUCTS.BROWSE_PRODUCTS}
          </Link>
        </div>
      ) : null}

      <div className="grid gap-4">
        {orders.map((order) => (
          <article key={order.id} className="neo-card bg-white p-5">
            <div className="flex flex-col items-start justify-between gap-4 border-b-2 border-black pb-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-lg font-black uppercase text-black sm:text-xl">
                  {order.orderNumber}
                </p>
                <p className="mt-1 text-sm font-semibold text-muted">
                  {new Date(order.createdAt).toLocaleString("vi-VN")}
                </p>
              </div>
              <StatusBadge value={order.status} domain="order" />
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
                    {item.refund ? (
                      <Link href={`/dashboard/refunds/${item.refund.id}`}>
                        <StatusBadge
                          value={item.refund.status}
                          domain="refund"
                          title={`Xem chi tiết yêu cầu hoàn tiền #${item.refund.id} (${getRefundStatusLabel(item.refund.status)})`}
                        />
                      </Link>
                    ) : null}
                    {order.status === "paid" && !item.refund ? (
                      <>
                        <Button
                          type="button"
                          variant="yellow"
                          className="!h-10"
                          onClick={() => setRefundSelection({ order, item })}
                        >
                          <RotateCcw aria-hidden="true" className="h-4 w-4 shrink-0" />
                          Yêu cầu hoàn tiền
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          className="!h-10"
                          onClick={() => setDisputeSelection({ order, item })}
                        >
                          <ShieldAlert aria-hidden="true" className="h-4 w-4 shrink-0" />
                          Tạo tranh chấp
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-lg font-black text-black">
                Tổng cộng: {formatCurrency(order.total)}
              </p>
              <div className="flex flex-wrap gap-2">
                {order.status === "pending" &&
                order.paymentAction &&
                order.paymentAction !== "NONE" ? (
                  <Link
                    href={`/checkout?orderId=${encodeURIComponent(order.id)}`}
                    className={buttonClassName("yellow")}
                  >
                    <CreditCard aria-hidden="true" className="h-4 w-4 shrink-0" />
                    Thanh toán
                  </Link>
                ) : null}
                {order.status === "pending" ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setOrderToCancel(order)}
                  >
                    <X aria-hidden="true" className="h-4 w-4 shrink-0" />
                    Hủy đơn hàng
                  </Button>
                ) : null}
                {order.status === "paid" ? (
                  <Link
                    href="/dashboard/downloads"
                    className={buttonClassName("secondary")}
                  >
                    <Download aria-hidden="true" className="h-4 w-4 shrink-0" />
                    Tải xuống
                  </Link>
                ) : null}
              </div>
            </div>
          </article>
        ))}
      </div>
      {!loading ? (
        <Pagination
          page={page}
          totalPages={totalPages}
          disabled={loading}
          onPageChange={async (nextPage) => {
            setLoadError("");
            setLoading(true);
            try {
              const result = await orderApi.getMinePage({
                page: nextPage,
                limit: 20,
              });
              setOrders(result.items);
              setPage(result.page);
              setTotalPages(result.totalPages);
            } catch (error) {
              setLoadError(
                error instanceof Error
                  ? error.message
                  : "Không thể tải lịch sử mua hàng.",
              );
              setToastType("error");
              setMessage(
                error instanceof Error
                  ? error.message
                  : "Không thể tải lịch sử mua hàng.",
              );
            } finally {
              setLoading(false);
            }
          }}
        />
      ) : null}
      <Dialog
        open={Boolean(disputeSelection)}
        title="Tạo tranh chấp"
        onClose={() => {
          if (submitting) return;
          setDisputeSelection(null);
          setDescription("");
          setDisputeAttachments([]);
        }}
        size="lg"
      >
        <div className="grid gap-4">
          <p className="font-black text-black">
            {disputeSelection?.item.productTitle}
          </p>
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
          <DisputeAttachmentPicker
            files={disputeAttachments}
            onChange={setDisputeAttachments}
            disabled={submitting}
            onError={(error) => {
              setToastType("error");
              setMessage(error);
            }}
          />
          <Button
            type="button"
            variant="pink"
            disabled={submitting || description.trim().length < 10}
            onClick={submitDispute}
          >
            {submitting ? (
              <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <Send aria-hidden="true" className="h-4 w-4 shrink-0" />
            )}
            {submitting ? "Đang gửi..." : "Gửi tranh chấp"}
          </Button>
        </div>
      </Dialog>
      <Dialog
        open={Boolean(refundSelection)}
        title="Yêu cầu hoàn tiền"
        onClose={() => {
          if (!submitting) setRefundSelection(null);
        }}
      >
        <div className="grid gap-4">
          <div className="border-2 border-black bg-paper p-3 shadow-brutal-sm">
            <p className="font-black text-black">
              {refundSelection?.item.productTitle}
            </p>
            <p className="mt-1 text-sm font-bold text-muted">
              Số tiền yêu cầu:{" "}
              {formatCurrency(refundSelection?.item.totalPrice ?? 0)}
            </p>
          </div>
          <p className="text-sm font-semibold leading-6 text-muted">
            Yêu cầu sẽ được quản trị viên xem xét. Việc chấp thuận chưa đồng nghĩa tiền
            đã được hoàn; trạng thái chỉ hoàn tất sau khi giao dịch hoàn tiền
            được xác nhận.
          </p>
          <div className="grid gap-3 border-2 border-black bg-paper p-4 shadow-brutal-sm">
            <div>
              <p className="font-black uppercase text-black">
                Thông tin nhận tiền hoàn
              </p>
              <p className="mt-1 text-sm font-semibold text-muted">
                Tiền hoàn sẽ được chuyển vào tài khoản này sau khi yêu cầu được
                chấp thuận. Vui lòng kiểm tra kỹ trước khi gửi.
              </p>
            </div>
            <label className="grid gap-2">
              <span className="text-sm font-black uppercase">Ngân hàng</span>
              <select
                value={refundBankCode}
                onChange={(event) => setRefundBankCode(event.target.value)}
                className="border-2 border-black bg-white px-3 py-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
              >
                {fallbackBanks.map((bank) => (
                  <option key={bank.code} value={bank.code}>
                    {bank.shortName}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2">
              <span className="text-sm font-black uppercase">Số tài khoản</span>
              <input
                value={refundAccountNumber}
                onChange={(event) => setRefundAccountNumber(event.target.value)}
                minLength={4}
                maxLength={50}
                autoComplete="off"
                className="border-2 border-black bg-white p-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
                placeholder="Ví dụ: 00123456789"
              />
            </label>
            <label className="grid gap-2">
              <span className="text-sm font-black uppercase">
                Tên chủ tài khoản
              </span>
              <input
                value={refundAccountName}
                onChange={(event) => setRefundAccountName(event.target.value)}
                minLength={2}
                maxLength={150}
                autoComplete="name"
                className="border-2 border-black bg-white p-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
                placeholder="NGUYỄN VĂN A"
              />
            </label>
            <div className="border-2 border-black bg-white p-3 text-sm font-bold">
              <p>
                {fallbackBanks.find((bank) => bank.code === refundBankCode)
                  ?.shortName ?? refundBankCode}
              </p>
              <p className="break-all">{refundAccountNumber.trim() || "—"}</p>
              <p>{refundAccountName.trim() || "—"}</p>
            </div>
          </div>
          <textarea
            value={refundReason}
            onChange={(event) => setRefundReason(event.target.value)}
            rows={5}
            maxLength={2000}
            className="border-2 border-black bg-white p-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
            placeholder="Mô tả lý do yêu cầu hoàn tiền (ít nhất 10 ký tự)"
          />
          <Button
            type="button"
            variant="yellow"
            disabled={
              submitting ||
              refundReason.trim().length < 10 ||
              refundAccountNumber.trim().length < 4 ||
              refundAccountName.trim().length < 2
            }
            onClick={submitRefund}
          >
            {submitting ? (
              <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <RotateCcw aria-hidden="true" className="h-4 w-4 shrink-0" />
            )}
            {submitting ? "Đang gửi..." : "Gửi yêu cầu hoàn tiền"}
          </Button>
        </div>
      </Dialog>
      <ConfirmDialog
        open={Boolean(orderToCancel)}
        title="Hủy đơn hàng"
        description="Bạn có thể hủy đơn hàng khi chưa thanh toán. Nếu đã áp dụng mã giảm giá, mã sẽ có thể được sử dụng lại sau khi hủy. Đơn hàng đã thanh toán không thể hủy và cần thực hiện yêu cầu hoàn tiền."
        confirmText="Hủy đơn"
        cancelText="Giữ đơn"
        variant="danger"
        loading={submitting}
        onConfirm={cancelOrder}
        onClose={() => setOrderToCancel(null)}
      />
      <Toast message={message} type={toastType} />
    </div>
  );
}
