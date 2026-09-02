"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { buttonClassName } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { sellerApi } from "@/lib/seller";
import { formatCurrency, formatStatus } from "@/lib/utils";
import type { SellerOrder } from "@/types/seller";
import { StatusBadge } from "@/components/admin/status-badge";

export default function SellerOrdersPage() {
  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const result = await sellerApi.getOrdersPage({ page: 1, limit: 20 });
        setOrders(result.items);
        setPage(result.page);
        setTotalPages(result.totalPages);
      } catch (error) {
        setMessage(
          error instanceof Error ? error.message : "Không thể tải đơn hàng.",
        );
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, []);

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">
          Đơn hàng người bán
        </p>
        <h1 className="mt-2 neo-page-title">
          Đơn hàng
        </h1>
      </div>

      <div className="grid gap-4">
        {loading ? (
          <div className="neo-card bg-white p-6 font-black uppercase">
            Đang tải đơn hàng...
          </div>
        ) : null}
        {!loading &&
          orders.map((order) => (
            <article key={order.id} className="neo-card bg-white p-5">
              <div className="flex flex-col items-start justify-between gap-4 border-b-2 border-black pb-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-lg font-black uppercase text-black sm:text-xl">
                    {order.orderNumber}
                  </p>
                  <p className="text-sm font-semibold text-muted">
                    {order.user?.email ?? "Người mua"} -{" "}
                    {new Date(order.createdAt).toLocaleString("vi-VN")}
                  </p>
                </div>
                <StatusBadge value={order.status} />
              </div>
              <div className="mt-4 grid gap-3">
                {order.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex justify-between gap-4 border-2 border-black bg-paper p-3 shadow-brutal-sm"
                  >
                    <div>
                      <p className="font-black text-black">
                        {item.productTitle}
                      </p>
                      <p className="text-sm font-semibold text-muted">
                        x{item.quantity}
                      </p>
                    </div>
                    <p className="font-black text-black">
                      {formatCurrency(item.totalPrice)}
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <p className="text-lg font-black text-black">
                  Tổng của người bán: {formatCurrency(order.total)}
                </p>
                <Link
                  href={`/seller/orders/${order.id}`}
                  className={buttonClassName("secondary", "h-10")}
                >
                  Chi tiết
                </Link>
              </div>
            </article>
          ))}
        {!loading && orders.length === 0 ? (
          <div className="neo-card bg-white p-8 text-center font-black uppercase text-muted">
            Chưa có đơn hàng
          </div>
        ) : null}
      </div>
      {!loading && totalPages > 1 ? (
        <div className="mt-4 flex items-center justify-between gap-3 neo-panel p-3">
          <button type="button" className={buttonClassName("secondary", "h-10")} disabled={page <= 1} onClick={async () => { const result = await sellerApi.getOrdersPage({ page: page - 1, limit: 20 }); setOrders(result.items); setPage(result.page); }}>Trang trước</button>
          <span className="font-black">{page}/{totalPages}</span>
          <button type="button" className={buttonClassName("secondary", "h-10")} disabled={page >= totalPages} onClick={async () => { const result = await sellerApi.getOrdersPage({ page: page + 1, limit: 20 }); setOrders(result.items); setPage(result.page); }}>Trang sau</button>
        </div>
      ) : null}
      <Toast message={message} type="error" />
    </div>
  );
}
