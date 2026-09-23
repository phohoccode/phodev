"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, ReceiptText, XCircle } from "lucide-react";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button, buttonClassName } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ConfirmationSummary } from "@/components/ui/confirmation-summary";
import { Dialog } from "@/components/ui/dialog";
import { ActionMenu } from "@/components/ui/action-menu";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { getUserFacingErrorMessage } from "@/lib/api";
import {
  getRefundSourceLabel,
  getRefundStatusLabel,
  getRefundWalletStatusLabel,
  getRefundMethodLabel,
  getRefundProviderLabel,
  getRefundProviderStatusLabel,
} from "@/lib/refund-status";
import {
  getPaymentMethodLabel,
  getPaymentStatusLabel,
} from "@/lib/i18n/status-mapper";
import { getStatusLabel } from "@/lib/status-presentation";
import { formatCurrency } from "@/lib/utils";
import type { Refund } from "@/types/refund";

type Action = "approve" | "reject" | "complete";

const ACTION_COPY: Record<Action, { title: string; description: string }> = {
  approve: {
    title: "Chấp thuận hoàn tiền",
    description:
      "Yêu cầu sẽ chuyển sang chờ hoàn tiền thủ công. Chưa có khoản tiền nào được xác nhận đã hoàn ở bước này.",
  },
  reject: {
    title: "Từ chối hoàn tiền",
    description:
      "Khoản tiền người bán đang được giữ sẽ được trả lại đúng bucket nếu không còn tranh chấp đang hoạt động.",
  },
  complete: {
    title: "Xác nhận đã hoàn tiền",
    description:
      "Chỉ xác nhận khi bạn đã kiểm tra và chắc chắn giao dịch hoàn tiền thực tế đã hoàn tất. Sau khi xác nhận, hệ thống sẽ tự động cập nhật số dư liên quan và chỉ xử lý một lần.",
  },
};

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="grid gap-1 border-b-2 border-black/15 py-3 sm:grid-cols-[13rem_1fr] sm:gap-4">
      <dt className="font-black uppercase text-black">{label}</dt>
      <dd className="min-w-0 break-words font-semibold text-muted">{value}</dd>
    </div>
  );
}

export default function AdminRefundDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [refund, setRefund] = useState<Refund | null>(null);
  const [adminNote, setAdminNote] = useState("");
  const [manualRefundReference, setManualRefundReference] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  async function load() {
    try {
      setLoading(true);
      const next = await adminApi.refund(id);
      setRefund(next);
      setAdminNote(next.adminNote ?? "");
      setManualRefundReference(
        next.manualRefundReference ?? next.providerRefundId ?? "",
      );
    } catch (error) {
      setToastType("error");
      setMessage(
        getUserFacingErrorMessage(error, "Không thể tải yêu cầu hoàn tiền."),
      );
    } finally {
      setLoading(false);
    }
  }

  async function runAction() {
    if (!action) return;
    try {
      setSaving(true);
      const next =
        action === "approve"
          ? await adminApi.approveRefund(id, adminNote)
          : action === "reject"
            ? await adminApi.rejectRefund(id, adminNote)
            : await adminApi.completeRefund(id, {
                manualRefundReference: manualRefundReference.trim(),
                adminNote,
              });
      setRefund(next);
      setAction(null);
      setToastType("success");
      setMessage(
        action === "complete"
          ? "Đã xác nhận hoàn tiền."
          : "Đã cập nhật yêu cầu hoàn tiền.",
      );
    } catch (error) {
      setToastType("error");
      setMessage(
        getUserFacingErrorMessage(error, "Không thể xử lý hoàn tiền."),
      );
    } finally {
      setSaving(false);
      window.setTimeout(() => setMessage(""), 3000);
    }
  }

  useEffect(() => {
    void load();
  }, [id]);

  if (loading)
    return <AdminLoadingState label="ĐANG TẢI YÊU CẦU HOÀN TIỀN..." />;
  if (!refund) {
    return (
      <div className="neo-card bg-white p-6 font-black uppercase">
        Không tìm thấy yêu cầu hoàn tiền.
      </div>
    );
  }

  const canApprove = refund.status === "REQUESTED";
  const canReject = ["REQUESTED", "APPROVED", "FAILED"].includes(refund.status);
  const canComplete = ["APPROVED", "FAILED"].includes(refund.status);
  const hasDestination = Boolean(
    refund.refundMethod === "MANUAL_BANK_TRANSFER" &&
    refund.refundBankCode &&
    refund.refundBankName &&
    refund.refundAccountNumber &&
    refund.refundAccountName,
  );

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge value={refund.status} domain="refund" />
          <StatusBadge value={refund.walletStatus} domain="refund_wallet" />
        </div>
        <h1 className="mt-3 neo-page-title">{refund.order.orderNumber}</h1>
        <p className="mt-2 font-semibold text-muted">
          {refund.orderItem.productTitle} · {formatCurrency(refund.amount)}
        </p>
      </div>

      <section className="neo-card bg-white p-5">
        <dl>
          <DetailRow
            label="Người mua"
            value={`${refund.buyer.fullName ?? "-"} · ${refund.buyer.email}`}
          />
          <DetailRow
            label="Người bán"
            value={`${refund.seller.shopName} · ${refund.seller.slug}`}
          />
          <DetailRow label="Sản phẩm" value={refund.orderItem.productTitle} />
          <DetailRow
            label="Giá gốc"
            value={formatCurrency(refund.orderItem.unitPrice)}
          />
          <DetailRow
            label="Giảm giá"
            value={formatCurrency(refund.orderItem.discountAmount)}
          />
          <DetailRow
            label="Số tiền hoàn"
            value={formatCurrency(refund.amount)}
          />
          <DetailRow
            label="Tiền người bán nhận"
            value={formatCurrency(refund.sellerAmount)}
          />
          <DetailRow
            label="Phí nền tảng"
            value={formatCurrency(refund.platformFee)}
          />
          <DetailRow
            label="Thanh toán"
            value={`${getPaymentMethodLabel(refund.payment.method)} · ${getPaymentStatusLabel(refund.payment.status)} · ${formatCurrency(refund.payment.amount)}`}
          />
          <DetailRow
            label="Mã giao dịch"
            value={
              refund.payment.providerTransactionId ??
              refund.payment.transactionId ??
              "-"
            }
          />
          <DetailRow
            label="Nguồn yêu cầu"
            value={getRefundSourceLabel(refund.source)}
          />
          <DetailRow label="Lý do hoàn tiền" value={refund.reason} />
          <DetailRow
            label="GIAO DỊCH NGƯỜI BÁN"
            value={
              refund.sourceTransaction
                ? `${getStatusLabel("seller_transaction", refund.sourceTransaction.status)} · ${refund.sourceTransaction.id}`
                : "Chưa có giao dịch nguồn; cần kiểm tra thủ công"
            }
          />
          <DetailRow
            label="Phương thức hoàn tiền"
            value={`${getRefundProviderLabel(refund.provider)} · ${getRefundProviderStatusLabel(refund.providerStatus)}`}
          />
          <DetailRow
            label="Mã hoàn tiền"
            value={
              refund.manualRefundReference ?? refund.providerRefundId ?? "-"
            }
          />
          <DetailRow
            label="Ngày yêu cầu"
            value={new Date(refund.requestedAt).toLocaleString("vi-VN")}
          />
          <DetailRow label="Lỗi gần nhất" value={refund.failureReason ?? "-"} />
          <DetailRow
            label="Tranh chấp"
            value={
              refund.dispute ? (
                <Link
                  href={`/admin/disputes/${refund.dispute.id}`}
                  className="font-black text-black underline"
                >
                  {refund.dispute.id} ·{" "}
                  {getStatusLabel("dispute", refund.dispute.status)}
                </Link>
              ) : (
                "Không có"
              )
            }
          />
        </dl>

        <div className="mt-5 border-2 border-black bg-paper p-4 shadow-brutal-sm">
          <h2 className="text-lg font-black uppercase text-black">
            Thông tin hoàn tiền
          </h2>
          <dl className="mt-2">
            <DetailRow
              label="Phương thức nhận tiền"
              value={
                refund.refundMethod
                  ? getRefundMethodLabel(refund.refundMethod)
                  : "Chuyển khoản thủ công (dữ liệu cũ)"
              }
            />
            <DetailRow
              label="Ngân hàng"
              value={refund.refundBankName ?? "Chưa có thông tin"}
            />
            <DetailRow
              label="Số tài khoản"
              value={refund.refundAccountNumber ?? "Chưa có thông tin"}
            />
            <DetailRow
              label="Chủ tài khoản"
              value={refund.refundAccountName ?? "Chưa có thông tin"}
            />
            <DetailRow label="Số tiền" value={formatCurrency(refund.amount)} />
          </dl>
          {!hasDestination && refund.status !== "COMPLETED" ? (
            <p className="mt-3 border-2 border-black bg-punch p-3 font-black text-black">
              Người mua chưa cung cấp đủ thông tin nhận hoàn tiền. Không thể
              chấp thuận hoặc xác nhận hoàn tất.
            </p>
          ) : null}
        </div>

        <label className="mt-5 grid gap-2">
          <span className="text-sm font-black uppercase">
            Ghi chú quản trị viên
          </span>
          <textarea
            value={adminNote}
            onChange={(event) => setAdminNote(event.target.value)}
            rows={4}
            maxLength={2000}
            className="border-2 border-black bg-white p-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
          />
        </label>

        <div className="mt-5 flex flex-wrap gap-2">
          {canApprove ? (
            <Button
              type="button"
              variant="yellow"
              disabled={saving || !hasDestination}
              onClick={() => setAction("approve")}
            >
              <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
              Chấp thuận
            </Button>
          ) : null}
          {canComplete ? (
            <Button
              type="button"
              variant="secondary"
              disabled={saving || !hasDestination}
              onClick={() => setAction("complete")}
            >
              <ReceiptText aria-hidden="true" className="h-4 w-4 shrink-0" />
              Xác nhận đã hoàn tiền
            </Button>
          ) : null}
          {canReject ? (
            <ActionMenu
              label={`Thao tác khác cho yêu cầu ${refund.order.orderNumber}`}
              items={[
                {
                  key: "reject",
                  label: "Từ chối hoàn tiền",
                  icon: <XCircle aria-hidden="true" className="h-4 w-4" />,
                  destructive: true,
                  disabled: saving || refund.source === "LATE_PAYMENT",
                  onSelect: () => setAction("reject"),
                },
              ]}
            />
          ) : null}
          <Link href="/admin/refunds" className={buttonClassName("secondary")}>
            <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" />
            Quay lại danh sách
          </Link>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(action && action !== "complete")}
        title={
          action === "approve"
            ? "Duyệt yêu cầu hoàn tiền?"
            : "Từ chối yêu cầu hoàn tiền?"
        }
        description={action ? ACTION_COPY[action].description : ""}
        confirmText={
          action === "approve" ? "Duyệt hoàn tiền" : "Từ chối hoàn tiền"
        }
        cancelText="Hủy"
        variant={action === "reject" ? "danger" : "default"}
        loading={saving}
        onConfirm={runAction}
        onClose={() => setAction(null)}
      >
        <ConfirmationSummary
          items={[
            {
              label: "Người mua",
              value: `${refund.buyer.fullName ?? "-"} · ${refund.buyer.email}`,
            },
            { label: "Mã đơn hàng", value: refund.order.orderNumber },
            { label: "Số tiền hoàn", value: formatCurrency(refund.amount) },
            {
              label: "Trạng thái hiện tại",
              value: getRefundStatusLabel(refund.status),
            },
          ]}
        />
      </ConfirmDialog>
      <Dialog
        open={action === "complete"}
        title="Xác nhận đã hoàn tiền"
        onClose={() => {
          if (!saving) setAction(null);
        }}
      >
        <div className="grid gap-4">
          <div className="border-2 border-black bg-paper p-4 font-bold shadow-brutal-sm">
            <p>Ngân hàng: {refund.refundBankName ?? "Chưa có thông tin"}</p>
            <p className="break-all">
              Số tài khoản: {refund.refundAccountNumber ?? "Chưa có thông tin"}
            </p>
            <p>
              Chủ tài khoản: {refund.refundAccountName ?? "Chưa có thông tin"}
            </p>
            <p>Số tiền: {formatCurrency(refund.amount)}</p>
          </div>
          <p className="text-sm font-semibold leading-6 text-muted">
            Chỉ xác nhận sau khi giao dịch chuyển khoản thực tế đã hoàn tất. Hệ
            thống sẽ đảo sổ seller đúng một lần khi lưu xác nhận này.
          </p>
          <label className="grid gap-2">
            <span className="text-sm font-black uppercase">
              Mã giao dịch hoặc mã tham chiếu
            </span>
            <input
              value={manualRefundReference}
              onChange={(event) => setManualRefundReference(event.target.value)}
              maxLength={191}
              autoFocus
              placeholder="Ví dụ: FT260823123456789"
              className="border-2 border-black bg-white p-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
            />
          </label>
          <Button
            type="button"
            variant="yellow"
            disabled={
              saving || !hasDestination || !manualRefundReference.trim()
            }
            onClick={runAction}
          >
            <ReceiptText aria-hidden="true" className="h-4 w-4 shrink-0" />
            {saving ? "Đang xác nhận..." : "Xác nhận hoàn tất"}
          </Button>
        </div>
      </Dialog>
      <Toast message={message} type={toastType} />
    </div>
  );
}
