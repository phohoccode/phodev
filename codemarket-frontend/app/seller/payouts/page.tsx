"use client";

import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { sellerApi } from "@/lib/seller";
import { formatCurrency } from "@/lib/utils";
import type { PayoutRequest, SellerWallet } from "@/types/seller";

export default function SellerPayoutsPage() {
  const [wallet, setWallet] = useState<SellerWallet | null>(null);
  const [items, setItems] = useState<PayoutRequest[]>([]);
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  async function load() {
    try {
      setLoading(true);
      const [nextWallet, payouts] = await Promise.all([sellerApi.getWallet(), sellerApi.getPayouts()]);
      setWallet(nextWallet);
      setItems(payouts.items);
    } catch (error) {
      setToastType("error");
      setMessage(error instanceof Error ? error.message : "Không thể tải yêu cầu rút tiền.");
    } finally {
      setLoading(false);
    }
  }

  async function createPayout(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      setSubmitting(true);
      await sellerApi.createPayout({ amount: Number(amount) });
      setAmount("");
      setToastType("success");
      setMessage("Đã tạo yêu cầu rút tiền.");
      await load();
    } catch (error) {
      setToastType("error");
      setMessage(error instanceof Error ? error.message : "Không thể tạo yêu cầu rút tiền.");
    } finally {
      setSubmitting(false);
      window.setTimeout(() => setMessage(""), 2600);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">Rút tiền</p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">Yêu cầu payout</h1>
      </div>

      <section className="neo-card mb-6 bg-white p-5">
        <p className="text-sm font-black uppercase text-muted">Số dư khả dụng</p>
        <p className="mt-2 text-3xl font-black text-black tabular-nums">{formatCurrency(wallet?.availableBalance ?? 0)}</p>
        <form onSubmit={createPayout} className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
          <Input value={amount} onChange={(e) => setAmount(e.target.value)} type="number" min={1000} placeholder="Số tiền muốn rút" required />
          <Button type="submit" disabled={submitting || Number(amount) <= 0}>{submitting ? "Đang gửi..." : "Tạo yêu cầu"}</Button>
        </form>
        <p className="mt-2 text-sm font-semibold text-muted">Cần cập nhật thông tin ngân hàng trước khi tạo yêu cầu.</p>
      </section>

      {loading ? <div className="neo-card bg-white p-6 font-black uppercase">Đang tải payout...</div> : null}
      <div className="grid gap-4">
        {items.map((item) => (
          <article key={item.id} className="neo-card bg-white p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <p className="text-xl font-black text-black">{formatCurrency(item.amount)}</p>
                <p className="text-sm font-semibold text-muted">{item.bankName} - {item.bankAccountNumber}</p>
              </div>
              <StatusBadge value={item.status} />
            </div>
            {item.adminNote ? <p className="mt-3 break-words font-semibold text-muted">{item.adminNote}</p> : null}
          </article>
        ))}
        {!items.length && !loading ? <div className="neo-card bg-white p-6 font-black uppercase">Chưa có yêu cầu rút tiền.</div> : null}
      </div>
      <Toast message={message} type={toastType} />
    </div>
  );
}
