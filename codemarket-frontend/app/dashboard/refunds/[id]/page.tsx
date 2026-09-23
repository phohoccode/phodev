"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Loader2, Save } from "lucide-react";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button, buttonClassName } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { fallbackBanks } from "@/lib/banks";
import { refundApi } from "@/lib/commerce";
import { getUserFacingErrorMessage } from "@/lib/api";
import {
  getRefundMethodLabel,
} from "@/lib/refund-status";
import { formatCurrency } from "@/lib/utils";
import type { Refund } from "@/types/refund";

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="grid gap-1 border-b-2 border-black/15 py-3 sm:grid-cols-[12rem_1fr] sm:gap-4">
      <dt className="font-black uppercase text-black">{label}</dt>
      <dd className="min-w-0 break-words font-semibold text-muted">{value}</dd>
    </div>
  );
}

export default function BuyerRefundDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [refund, setRefund] = useState<Refund | null>(null);
  const [bankCode, setBankCode] = useState(fallbackBanks[0].code);
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  function applyRefund(next: Refund) {
    setRefund(next);
    setBankCode(next.refundBankCode ?? fallbackBanks[0].code);
    setAccountNumber(next.refundAccountNumber ?? "");
    setAccountName(next.refundAccountName ?? "");
  }

  useEffect(() => {
    async function load() {
      try {
        applyRefund(await refundApi.getOne(id));
      } catch (error) {
        setToastType("error");
        setMessage(
          getUserFacingErrorMessage(error, "Không thể tải yêu cầu hoàn tiền."),
        );
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [id]);

  const hasDestination = Boolean(
    refund?.refundBankCode &&
    refund.refundAccountNumber &&
    refund.refundAccountName,
  );
  const canEdit =
    refund?.status === "REQUESTED" ||
    (!hasDestination &&
      (refund?.status === "APPROVED" || refund?.status === "FAILED"));
  const selectedBank = useMemo(
    () => fallbackBanks.find((bank) => bank.code === bankCode),
    [bankCode],
  );

  async function saveDestination() {
    try {
      setSaving(true);
      applyRefund(
        await refundApi.updateDestination(id, {
          bankCode,
          accountNumber,
          accountName,
        }),
      );
      setToastType("success");
      setMessage("Đã cập nhật thông tin nhận hoàn tiền.");
    } catch (error) {
      setToastType("error");
      setMessage(
        getUserFacingErrorMessage(
          error,
          "Không thể cập nhật thông tin nhận hoàn tiền.",
        ),
      );
    } finally {
      setSaving(false);
      window.setTimeout(() => setMessage(""), 3000);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-3 py-8 sm:px-6">
        <div className="neo-card bg-white p-6 font-black uppercase">
          Đang tải yêu cầu hoàn tiền...
        </div>
      </div>
    );
  }

  if (!refund) {
    return (
      <div className="mx-auto max-w-4xl px-3 py-8 sm:px-6">
        <div className="neo-card bg-white p-6 font-black uppercase">
          Không tìm thấy yêu cầu hoàn tiền.
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-3 py-6 sm:px-6 lg:py-8">
      <div className="neo-panel mb-6 bg-paper p-6">
        <StatusBadge
          value={refund.status}
          domain="refund"
        />
        <h1 className="mt-3 neo-page-title">Yêu cầu hoàn tiền</h1>
        <p className="mt-2 font-semibold text-muted">
          {refund.order.orderNumber} · {refund.orderItem.productTitle}
        </p>
      </div>

      <section className="neo-card bg-white p-5">
        <dl>
          <DetailRow label="Số tiền" value={formatCurrency(refund.amount)} />
          <DetailRow label="Lý do hoàn tiền" value={refund.reason} />
          <DetailRow
            label="Phương thức hoàn tiền"
            value={
              refund.refundMethod
                ? getRefundMethodLabel(refund.refundMethod)
                : "Chuyển khoản thủ công (dữ liệu cũ)"
            }
          />
          <DetailRow
            label="Ngày yêu cầu"
            value={new Date(refund.requestedAt).toLocaleString("vi-VN")}
          />
          {refund.completedAt ? (
            <DetailRow
              label="Ngày hoàn tất"
              value={new Date(refund.completedAt).toLocaleString("vi-VN")}
            />
          ) : null}
          <DetailRow
            label="Mã tham chiếu hoàn tiền"
            value={
              refund.manualRefundReference ?? refund.providerRefundId ?? "—"
            }
          />
        </dl>

        <div className="mt-6 border-2 border-black bg-paper p-4 shadow-brutal-sm">
          <h2 className="text-lg font-black uppercase text-black">
            Thông tin nhận hoàn tiền
          </h2>
          {!hasDestination ? (
            <p className="mt-2 font-semibold text-punch">
              Chưa có thông tin nhận hoàn tiền. Vui lòng bổ sung để quản trị viên có thể
              xử lý yêu cầu.
            </p>
          ) : null}
          <div className="mt-4 grid gap-3">
            <label className="grid gap-2">
              <span className="text-sm font-black uppercase">Ngân hàng</span>
              <select
                value={bankCode}
                disabled={!canEdit}
                onChange={(event) => setBankCode(event.target.value)}
                className="border-2 border-black bg-white p-3 font-bold shadow-brutal-sm outline-none disabled:cursor-not-allowed disabled:opacity-70"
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
                value={accountNumber}
                disabled={!canEdit}
                onChange={(event) => setAccountNumber(event.target.value)}
                minLength={4}
                maxLength={50}
                className="border-2 border-black bg-white p-3 font-bold shadow-brutal-sm outline-none disabled:cursor-not-allowed disabled:opacity-70"
              />
            </label>
            <label className="grid gap-2">
              <span className="text-sm font-black uppercase">
                Tên chủ tài khoản
              </span>
              <input
                value={accountName}
                disabled={!canEdit}
                onChange={(event) => setAccountName(event.target.value)}
                minLength={2}
                maxLength={150}
                className="border-2 border-black bg-white p-3 font-bold shadow-brutal-sm outline-none disabled:cursor-not-allowed disabled:opacity-70"
              />
            </label>
            {canEdit ? (
              <Button
                type="button"
                variant="yellow"
                disabled={
                  saving ||
                  accountNumber.trim().length < 4 ||
                  accountName.trim().length < 2
                }
                onClick={saveDestination}
              >
                {saving ? (
                  <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                ) : (
                  <Save aria-hidden="true" className="h-4 w-4" />
                )}
                {saving ? "Đang lưu..." : "Lưu thông tin nhận tiền"}
              </Button>
            ) : (
              <p className="text-sm font-semibold text-muted">
                Thông tin đã được khóa vì Quản trị viên đã bắt đầu xử lý yêu
                cầu.
              </p>
            )}
            {hasDestination ? (
              <p className="text-sm font-bold text-muted">
                {selectedBank?.shortName ?? refund.refundBankName} ·{" "}
                {accountNumber} · {accountName}
              </p>
            ) : null}
          </div>
        </div>

        <Link
          href="/dashboard/purchases"
          className={`${buttonClassName("secondary")} mt-5`}
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Quay lại đơn mua
        </Link>
      </section>
      <Toast message={message} type={toastType} />
    </div>
  );
}
