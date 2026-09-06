"use client";

import { useEffect, useState } from "react";
import { Banknote, Clock, HandCoins, ShieldAlert, Wallet } from "lucide-react";
import { ErrorState } from "@/components/common/error-state";
import { StatusBadge } from "@/components/admin/status-badge";
import { SellerStatCard } from "@/components/seller/seller-stat-card";
import { Toast } from "@/components/ui/toast";
import { Pagination } from "@/components/ui/pagination";
import { sellerApi } from "@/lib/seller";
import { formatCurrency, formatStatus } from "@/lib/utils";
import type { SellerTransaction, SellerWallet, SellerWalletAdjustment } from "@/types/seller";

export default function SellerWalletPage() {
  const [wallet, setWallet] = useState<SellerWallet | null>(null);
  const [transactions, setTransactions] = useState<SellerTransaction[]>([]);
  const [adjustments, setAdjustments] = useState<SellerWalletAdjustment[]>([]);
  const [transactionPage, setTransactionPage] = useState(1);
  const [transactionTotalPages, setTransactionTotalPages] = useState(1);
  const [adjustmentPage, setAdjustmentPage] = useState(1);
  const [adjustmentTotalPages, setAdjustmentTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");

  async function loadPage(nextTransactionPage = transactionPage, nextAdjustmentPage = adjustmentPage) {
      setLoading(true);
      setLoadError("");
      try {
        const [nextWallet, nextTransactions, nextAdjustments] = await Promise.all([
          sellerApi.getWallet(),
          sellerApi.getWalletTransactions({ page: nextTransactionPage, limit: 20 }),
          sellerApi.getWalletAdjustments({ page: nextAdjustmentPage, limit: 20 }),
        ]);
        setWallet(nextWallet);
        setTransactions(nextTransactions.items);
        setTransactionPage(nextTransactions.page);
        setTransactionTotalPages(nextTransactions.totalPages);
        setAdjustments(nextAdjustments.items);
        setAdjustmentPage(nextAdjustments.page);
        setAdjustmentTotalPages(nextAdjustments.totalPages);
      } catch (error) {
        setLoadError(
          error instanceof Error ? error.message : "Không thể tải ví người bán.",
        );
        setMessage(
          error instanceof Error
            ? error.message
            : "Không thể tải ví người bán.",
        );
      } finally {
        setLoading(false);
      }
  }

  useEffect(() => {
    void loadPage(1, 1);
  }, []);

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">Ví người bán</p>
        <h1 className="mt-2 neo-page-title">
          Số dư và giao dịch
        </h1>
      </div>

      {loading && !wallet && transactions.length === 0 && adjustments.length === 0 ? (
        <div className="neo-card mb-6 bg-white p-6 font-black uppercase">
          Đang tải ví...
        </div>
      ) : null}
      {loading &&
      (wallet || transactions.length > 0 || adjustments.length > 0) ? (
        <p className="mb-3 text-sm font-black uppercase text-muted" role="status">
          Đang cập nhật ví...
        </p>
      ) : null}

      <div className="grid gap-4 md:grid-cols-5">
        <SellerStatCard
          label="Tổng doanh thu"
          value={
            loading
              ? "Đang tải..."
              : loadError
                ? "—"
                : formatCurrency(wallet?.totalRevenue ?? 0)
          }
          tone="yellow"
          icon={Banknote}
        />
        <SellerStatCard
          label="Khả dụng"
          value={
            loading
              ? "Đang tải..."
              : loadError
                ? "—"
                : formatCurrency(wallet?.availableBalance ?? 0)
          }
          tone="green"
          icon={Wallet}
        />
        <SellerStatCard
          label="Đang chờ"
          value={
            loading
              ? "Đang tải..."
              : loadError
                ? "—"
                : formatCurrency(wallet?.pendingBalance ?? 0)
          }
          tone="blue"
          icon={Clock}
        />
        <SellerStatCard
          label="Bị giữ"
          value={
            loading
              ? "Đang tải..."
              : loadError
                ? "—"
                : formatCurrency(wallet?.heldBalance ?? 0)
          }
          tone="pink"
          icon={ShieldAlert}
        />
        <SellerStatCard
          label="Đã rút"
          value={
            loading
              ? "Đang tải..."
              : loadError
                ? "—"
                : formatCurrency(wallet?.withdrawnBalance ?? 0)
          }
          tone="yellow"
          icon={HandCoins}
        />
      </div>

      <section className="mt-6 neo-card bg-white p-5">
        <h2 className="border-b-2 border-black pb-3 neo-section-title">
          Lịch sử giao dịch
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse text-left">
            <thead>
              <tr className="border-b-2 border-black">
                <th className="p-3 font-black uppercase">Loại</th>
                <th className="p-3 font-black uppercase">Sản phẩm</th>
                <th className="p-3 font-black uppercase">Trạng thái</th>
                <th className="p-3 text-right font-black uppercase">Giá bán</th>
                <th className="p-3 text-right font-black uppercase">Phí</th>
                <th className="p-3 text-right font-black uppercase">Thực nhận</th>
                <th className="p-3 font-black uppercase">Ngày</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((item) => (
                <tr key={item.id} className="border-b-2 border-black">
                  <td className="p-3 font-bold uppercase">
                    {formatStatus(item.type)}
                  </td>
                  <td
                    className="max-w-[260px] truncate p-3 font-bold"
                    title={
                      item.product?.title ?? item.order?.orderNumber ?? item.id
                    }
                  >
                    {item.product?.title ?? item.order?.orderNumber ?? "-"}
                  </td>
                  <td className="p-3">
                    <StatusBadge value={item.status} domain="seller_transaction" />
                  </td>
                  <td className="p-3 text-right font-black tabular-nums">
                    {formatCurrency(item.grossAmount)}
                  </td>
                  <td className="p-3 text-right font-black tabular-nums" title={`Phí nền tảng ${item.platformFeeRate ?? 0}%`}>
                    {formatCurrency(item.platformFee)}
                  </td>
                  <td className="p-3 text-right font-black tabular-nums">
                    {formatCurrency(item.netAmount)}
                  </td>
                  <td className="p-3 font-semibold">
                    {new Date(item.createdAt).toLocaleDateString("vi-VN")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!transactions.length && !loading && loadError ? (
            <ErrorState message="Không thể tải ví người bán. Vui lòng thử lại." />
          ) : null}
          {!transactions.length && !loading && !loadError ? (
            <p className="p-4 font-black uppercase text-muted">
              Chưa có giao dịch.
            </p>
          ) : null}
        </div>
      </section>
      {!loading ? <Pagination page={transactionPage} totalPages={transactionTotalPages} onPageChange={(nextPage) => void loadPage(nextPage, adjustmentPage)} /> : null}
      <section className="mt-6 neo-card bg-white p-5">
        <h2 className="border-b-2 border-black pb-3 neo-section-title">Lịch sử điều chỉnh số dư</h2>
        <div className="mt-4 space-y-2">
          {adjustments.map((item) => (
            <div key={item.id} className="flex flex-wrap justify-between gap-2 border-b-2 border-black py-3">
              <span className="font-black">{item.direction === "CREDIT" ? "Cộng tiền" : "Trừ tiền"}</span>
              <span className="font-black tabular-nums">{item.direction === "CREDIT" ? "+" : "-"}{formatCurrency(item.amount)}</span>
              <span className="text-sm font-semibold text-muted">{new Date(item.createdAt).toLocaleDateString("vi-VN")}</span>
            </div>
          ))}
          {!adjustments.length && !loading && !loadError ? <p className="font-semibold text-muted">Chưa có điều chỉnh số dư.</p> : null}
        </div>
      {!loading ? <Pagination page={adjustmentPage} totalPages={adjustmentTotalPages} onPageChange={(nextPage) => void loadPage(transactionPage, nextPage)} /> : null}
      </section>
      <Toast message={message} type="error" />
    </div>
  );
}
