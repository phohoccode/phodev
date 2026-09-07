"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ErrorState } from "@/components/common/error-state";
import { Banknote, Eye, Landmark, Wallet, WalletCards } from "lucide-react";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { ConfirmationSummary } from "@/components/ui/confirmation-summary";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Toast } from "@/components/ui/toast";
import { sellerApi } from "@/lib/seller";
import { cn, formatCurrency } from "@/lib/utils";
import type {
  PayoutRequest,
  SellerPayoutLimits,
  SellerWallet,
} from "@/types/seller";

const PAYOUT_AMOUNTS = [50_000, 100_000, 200_000, 500_000];
const MIN_PAYOUT_AMOUNT = PAYOUT_AMOUNTS[0];

export default function SellerPayoutsPage() {
  const [wallet, setWallet] = useState<SellerWallet | null>(null);
  const [items, setItems] = useState<PayoutRequest[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [limits, setLimits] = useState<SellerPayoutLimits | null>(null);
  const [selectedAmount, setSelectedAmount] = useState<number | null>(null);
  const [hasPayoutMethod, setHasPayoutMethod] = useState(false);
  const [payoutMethod, setPayoutMethod] = useState<{
    bankName: string;
    bankAccountNumber: string;
    bankAccountName: string;
  } | null>(null);
  const [confirmPayout, setConfirmPayout] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const payoutAttemptKeyRef = useRef<string | null>(null);

  async function load(nextPage = page) {
    try {
      setLoading(true);
      setLoadError("");
      const [nextWallet, payouts, payoutMethod, payoutLimits] =
        await Promise.all([
          sellerApi.getWallet(),
          sellerApi.getPayouts({ page: nextPage, limit: 20 }),
          sellerApi.getPayoutMethod(),
          sellerApi.getPayoutLimits(),
        ]);
      setWallet(nextWallet);
      setItems(payouts.items);
      setPage(payouts.page);
      setTotalPages(payouts.totalPages);
      setLimits(payoutLimits);
      setPayoutMethod(payoutMethod.payoutMethod);
      setHasPayoutMethod(
        Boolean(
          payoutMethod.configured &&
          payoutMethod.payoutMethod?.bankName &&
          payoutMethod.payoutMethod.bankAccountNumber &&
          payoutMethod.payoutMethod.bankAccountName,
        ),
      );
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Không thể tải yêu cầu rút tiền.",
      );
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

    setConfirmPayout(true);
  }

  async function submitPayout() {
    if (!selectedAmount || !payoutMethod) return;
    try {
      setSubmitting(true);
      payoutAttemptKeyRef.current ??= window.crypto.randomUUID();
      await sellerApi.createPayout({
        amount: selectedAmount,
        idempotencyKey: payoutAttemptKeyRef.current,
      });
      payoutAttemptKeyRef.current = null;
      setSelectedAmount(null);
      setConfirmPayout(false);
      setToastType("success");
      setMessage("Tạo yêu cầu rút tiền thành công.");
      await load(page);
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

  const availableBalance =
    limits?.availableBalance ?? wallet?.availableBalance ?? 0;
  const reservedPayoutAmount = items
    .filter((item) => item.status === "pending" || item.status === "approved")
    .reduce((sum, item) => sum + item.amount, 0);
  const withdrawableBalance = Math.max(
    0,
    availableBalance - reservedPayoutAmount,
  );
  const minPayoutAmount = limits?.minPayoutAmount ?? MIN_PAYOUT_AMOUNT;
  const remainingToday = limits?.remainingToday ?? Infinity;
  const eligibleByBalance = availableBalance >= minPayoutAmount;
  const eligibleByDailyLimit = remainingToday >= minPayoutAmount;
  const selectableAmounts = PAYOUT_AMOUNTS.filter(
    (amount) => amount <= withdrawableBalance && amount <= remainingToday,
  );
  const canCreatePayout =
    hasPayoutMethod &&
    eligibleByBalance &&
    eligibleByDailyLimit &&
    Boolean(selectedAmount) &&
    selectableAmounts.includes(selectedAmount ?? 0) &&
    !submitting;

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">Rút tiền</p>
        <h1 className="mt-2 neo-page-title">Yêu cầu rút tiền</h1>
      </div>

      <section className="neo-card mb-6 bg-white p-5">
        <span className="mb-3 grid h-10 w-10 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
          <Wallet aria-hidden="true" className="h-5 w-5" />
        </span>
        <p className="text-sm font-black uppercase text-muted">
          Số dư khả dụng
        </p>
        <p className="mt-2 text-xl font-black text-black tabular-nums sm:text-2xl lg:text-3xl">
          {loading
            ? "Đang tải..."
            : loadError
              ? "—"
              : formatCurrency(availableBalance)}
        </p>
        <p className="mt-1 text-sm font-bold text-muted">
          {loading
            ? "Đang tải số dư..."
            : loadError
              ? "Không thể tải số dư."
              : "Có thể tạo yêu cầu: " + formatCurrency(withdrawableBalance)}
        </p>
        {limits ? (
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            <div className="border-2 border-black bg-paper p-3 shadow-brutal-sm">
              <p className="text-xs font-black uppercase text-muted">
                Giới hạn rút hôm nay
              </p>
              <p className="mt-1 font-black tabular-nums">
                {formatCurrency(limits.dailyLimit)}
              </p>
            </div>
            <div className="border-2 border-black bg-paper p-3 shadow-brutal-sm">
              <p className="text-xs font-black uppercase text-muted">
                Đã yêu cầu hôm nay
              </p>
              <p className="mt-1 font-black tabular-nums">
                {formatCurrency(limits.requestedToday)}
              </p>
            </div>
            <div className="border-2 border-black bg-acid p-3 shadow-brutal-sm">
              <p className="text-xs font-black uppercase text-muted">
                Còn có thể rút
              </p>
              <p className="mt-1 font-black tabular-nums">
                {formatCurrency(limits.remainingToday)}
              </p>
            </div>
          </div>
        ) : null}
        <p className="mt-3 border-2 border-black bg-paper p-3 text-sm font-black shadow-brutal-sm">
          {loading
            ? "Đang tải điều kiện rút tiền..."
            : hasPayoutMethod && eligibleByBalance && eligibleByDailyLimit
              ? "Đã đủ điều kiện rút tiền."
              : "Chưa đủ điều kiện rút tiền."}
        </p>

        {!loading && !loadError && !hasPayoutMethod ? (
          <div className="mt-4 border-2 border-black bg-punch/30 p-4 shadow-brutal-sm">
            <p className="font-black text-black">
              Bạn cần cập nhật thông tin ngân hàng trước khi tạo yêu cầu rút
              tiền.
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

        {!loading && !loadError && availableBalance < minPayoutAmount ? (
          <p className="mt-4 border-2 border-black bg-punch/30 p-4 font-black shadow-brutal-sm">
            Số dư khả dụng tối thiểu để rút tiền là 50.000đ.
          </p>
        ) : null}

        {!loadError && limits && limits.remainingToday < minPayoutAmount ? (
          <p className="mt-4 border-2 border-black bg-punch/30 p-4 font-black shadow-brutal-sm">
            Bạn đã đạt giới hạn rút tiền hôm nay.
          </p>
        ) : !loadError &&
          limits &&
          limits.remainingToday < Math.max(...PAYOUT_AMOUNTS) ? (
          <p className="mt-4 border-2 border-black bg-paper p-4 font-black shadow-brutal-sm">
            Bạn chỉ còn có thể rút tối đa{" "}
            {formatCurrency(limits.remainingToday)} hôm nay.
          </p>
        ) : null}

        <form onSubmit={createPayout} className="mt-5 grid gap-4">
          <div>
            <p className="neo-label">Chọn số tiền muốn rút</p>
            <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
              {PAYOUT_AMOUNTS.map((amount) => {
                const disabled =
                  loading ||
                  amount > withdrawableBalance ||
                  amount > remainingToday ||
                  !hasPayoutMethod;
                const selected = selectedAmount === amount;
                return (
                  <button
                    key={amount}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      setSelectedAmount(amount);
                      payoutAttemptKeyRef.current = window.crypto.randomUUID();
                    }}
                    className={cn(
                      "border-2 border-black px-3 py-4 text-center font-black uppercase shadow-brutal-sm transition",
                      selected ? "bg-acid shadow-brutal" : "bg-white",
                      disabled
                        ? "cursor-not-allowed opacity-40"
                        : "hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-acid hover:shadow-brutal",
                    )}
                  >
                    <Banknote
                      aria-hidden="true"
                      className="mx-auto mb-2 h-5 w-5"
                    />
                    {formatCurrency(amount)}
                  </button>
                );
              })}
            </div>
          </div>
          <Button
            type="submit"
            disabled={!canCreatePayout}
            className="inline-flex items-center gap-2"
          >
            <WalletCards aria-hidden="true" className="h-5 w-5" />
            {submitting ? "Đang gửi..." : "Tạo yêu cầu"}
          </Button>
        </form>
      </section>

      {loading && items.length === 0 ? (
        <div className="neo-card bg-white p-6 font-black uppercase">
          Đang tải yêu cầu rút tiền...
        </div>
      ) : null}
      {loading && items.length > 0 ? (
        <p className="mb-3 text-sm font-black uppercase text-muted" role="status">
          Đang cập nhật yêu cầu rút tiền...
        </p>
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
              <StatusBadge value={item.status} domain="payout" />
            </div>
            <p className="mt-3 text-sm">Ngày gửi: {new Date(item.requestedAt).toLocaleString('vi-VN')}</p>
            {item.paidAt && <p className="text-sm">Thanh toán lúc: {new Date(item.paidAt).toLocaleString('vi-VN')}</p>}
            <Link
              href={`/seller/payouts/${item.id}`}
              className="mt-3 inline-flex items-center gap-2 font-black underline"
            >
              <Eye aria-hidden="true" className="h-4 w-4 shrink-0" />
              Xem chi tiết{item.issue?.status === "OPEN" ? " · Đang đối soát" : ""}
            </Link>
            {item.sellerVisibleMessage ? (
              <p className="mt-3 break-words font-semibold text-muted">
                {item.sellerVisibleMessage}
              </p>
            ) : null}
          </article>
        ))}
        {!items.length && !loading && loadError ? (
          <ErrorState message="Không thể tải yêu cầu rút tiền. Vui lòng thử lại." />
        ) : null}
        {!items.length && !loading && !loadError ? (
          <div className="neo-card bg-white p-6 font-black uppercase">
            Chưa có yêu cầu rút tiền.
          </div>
        ) : null}
      </div>
      {!loading ? <Pagination page={page} totalPages={totalPages} onPageChange={(nextPage) => void load(nextPage)} /> : null}
      <Toast message={message} type={toastType} />
      <ConfirmDialog
        open={confirmPayout}
        title="Xác nhận yêu cầu rút tiền"
        description="Vui lòng kiểm tra kỹ thông tin nhận tiền trước khi gửi yêu cầu."
        confirmText="Gửi yêu cầu"
        variant="default"
        loading={submitting}
        onConfirm={submitPayout}
        onClose={() => {
          if (!submitting) setConfirmPayout(false);
        }}
      >
        {selectedAmount && payoutMethod ? (
          <ConfirmationSummary
            items={[
              {
                label: "Số tiền muốn rút",
                value: formatCurrency(selectedAmount),
              },
              {
                label: "Số dư có thể rút",
                value: formatCurrency(withdrawableBalance),
              },
              { label: "Ngân hàng", value: payoutMethod.bankName },
              {
                label: "Tài khoản",
                value: `******${payoutMethod.bankAccountNumber.slice(-4)}`,
              },
              { label: "Chủ tài khoản", value: payoutMethod.bankAccountName },
            ]}
            consequence="Yêu cầu sẽ được gửi đến quản trị viên để kiểm tra và xử lý."
          />
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
