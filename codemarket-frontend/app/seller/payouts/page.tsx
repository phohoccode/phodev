"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Banknote, CreditCard, Landmark, Wallet } from "lucide-react";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { sellerApi } from "@/lib/seller";
import { cn, formatCurrency } from "@/lib/utils";
import type { PayoutRequest, SellerWallet } from "@/types/seller";

const PAYOUT_AMOUNTS = [50_000, 100_000, 200_000, 500_000];
const MIN_PAYOUT_AMOUNT = PAYOUT_AMOUNTS[0];

export default function SellerPayoutsPage() {
  const [wallet, setWallet] = useState<SellerWallet | null>(null);
  const [items, setItems] = useState<PayoutRequest[]>([]);
  const [selectedAmount, setSelectedAmount] = useState<number | null>(null);
  const [hasPayoutMethod, setHasPayoutMethod] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  async function load() {
    try {
      setLoading(true);
      const [nextWallet, payouts, payoutMethod] = await Promise.all([
        sellerApi.getWallet(),
        sellerApi.getPayouts(),
        sellerApi.getPayoutMethod(),
      ]);
      setWallet(nextWallet);
      setItems(payouts.items);
      setHasPayoutMethod(
        Boolean(
          payoutMethod.configured &&
            payoutMethod.payoutMethod?.bankName &&
            payoutMethod.payoutMethod.bankAccountNumber &&
            payoutMethod.payoutMethod.bankAccountName,
        ),
      );
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Không thể tải yêu cầu rút tiền.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function createPayout(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedAmount) {
      setToastType("error");
      setMessage("Vui lòng chọn một mức rút tiền hợp lệ.");
      return;
    }

    try {
      setSubmitting(true);
      await sellerApi.createPayout({ amount: selectedAmount });
      setSelectedAmount(null);
      setToastType("success");
      setMessage("Tạo yêu cầu rút tiền thành công.");
      await load();
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Không thể tạo yêu cầu rút tiền.",
      );
    } finally {
      setSubmitting(false);
      window.setTimeout(() => setMessage(""), 2600);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const availableBalance = wallet?.availableBalance ?? 0;
  const reservedPayoutAmount = items
    .filter((item) => item.status === "pending" || item.status === "approved")
    .reduce((sum, item) => sum + item.amount, 0);
  const withdrawableBalance = Math.max(0, availableBalance - reservedPayoutAmount);
  const eligibleByBalance = availableBalance >= MIN_PAYOUT_AMOUNT;
  const selectableAmounts = PAYOUT_AMOUNTS.filter(
    (amount) => amount <= withdrawableBalance,
  );
  const canCreatePayout =
    hasPayoutMethod &&
    eligibleByBalance &&
    Boolean(selectedAmount) &&
    selectableAmounts.includes(selectedAmount ?? 0) &&
    !submitting;

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">Rút tiền</p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">
          Yêu cầu rút tiền
        </h1>
      </div>

      <section className="neo-card mb-6 bg-white p-5">
        <span className="mb-3 grid h-10 w-10 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
          <Wallet aria-hidden="true" className="h-5 w-5" />
        </span>
        <p className="text-sm font-black uppercase text-muted">
          Số dư khả dụng
        </p>
        <p className="mt-2 text-3xl font-black text-black tabular-nums">
          {formatCurrency(availableBalance)}
        </p>
        <p className="mt-1 text-sm font-bold text-muted">
          Có thể tạo yêu cầu: {formatCurrency(withdrawableBalance)}
        </p>
        <p className="mt-3 border-2 border-black bg-paper p-3 text-sm font-black shadow-brutal-sm">
          {hasPayoutMethod && eligibleByBalance
            ? "Đã đủ điều kiện rút tiền."
            : "Chưa đủ điều kiện rút tiền."}
        </p>

        {!hasPayoutMethod ? (
          <div className="mt-4 border-2 border-black bg-punch/30 p-4 shadow-brutal-sm">
            <p className="font-black text-black">
              Bạn cần cập nhật thông tin ngân hàng trước khi tạo yêu cầu rút tiền.
            </p>
            <Link
              href="/seller/payout-method"
              className="mt-3 inline-flex items-center gap-2 border-2 border-black bg-acid px-4 py-2 text-sm font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-brutal"
            >
              <Landmark aria-hidden="true" className="h-4 w-4" />
              Cập nhật ngân hàng
            </Link>
          </div>
        ) : null}

        {availableBalance < MIN_PAYOUT_AMOUNT ? (
          <p className="mt-4 border-2 border-black bg-punch/30 p-4 font-black shadow-brutal-sm">
            Số dư khả dụng tối thiểu để rút tiền là 50.000đ.
          </p>
        ) : null}

        <form onSubmit={createPayout} className="mt-5 grid gap-4">
          <div>
            <p className="neo-label">Chọn số tiền muốn rút</p>
            <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
              {PAYOUT_AMOUNTS.map((amount) => {
                const disabled = amount > withdrawableBalance || !hasPayoutMethod;
                const selected = selectedAmount === amount;
                return (
                  <button
                    key={amount}
                    type="button"
                    disabled={disabled}
                    onClick={() => setSelectedAmount(amount)}
                    className={cn(
                      "border-2 border-black px-3 py-4 text-center font-black uppercase shadow-brutal-sm transition",
                      selected ? "bg-acid shadow-brutal" : "bg-white",
                      disabled
                        ? "cursor-not-allowed opacity-40"
                        : "hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-acid hover:shadow-brutal",
                    )}
                  >
                    <Banknote aria-hidden="true" className="mx-auto mb-2 h-5 w-5" />
                    {formatCurrency(amount)}
                  </button>
                );
              })}
            </div>
          </div>
          <Button type="submit" disabled={!canCreatePayout} className="inline-flex items-center gap-2">
            <CreditCard aria-hidden="true" className="h-5 w-5" />
            {submitting ? "Đang gửi..." : "Tạo yêu cầu"}
          </Button>
        </form>
      </section>

      {loading ? (
        <div className="neo-card bg-white p-6 font-black uppercase">
          Đang tải yêu cầu rút tiền...
        </div>
      ) : null}
      <div className="grid gap-4">
        {items.map((item) => (
          <article key={item.id} className="neo-card bg-white p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <p className="text-xl font-black text-black">
                  {formatCurrency(item.amount)}
                </p>
                <p className="text-sm font-semibold text-muted">
                  {item.bankName} - {item.bankAccountNumber}
                </p>
              </div>
              <StatusBadge value={item.status} />
            </div>
            {item.adminNote ? (
              <p className="mt-3 break-words font-semibold text-muted">
                {item.adminNote}
              </p>
            ) : null}
          </article>
        ))}
        {!items.length && !loading ? (
          <div className="neo-card bg-white p-6 font-black uppercase">
            Chưa có yêu cầu rút tiền.
          </div>
        ) : null}
      </div>
      <Toast message={message} type={toastType} />
    </div>
  );
}
