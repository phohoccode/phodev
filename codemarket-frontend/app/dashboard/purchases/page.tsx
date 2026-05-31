"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { buttonClassName } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { VI } from "@/lib/i18n/vi";
import { orderApi } from "@/lib/commerce";
import { formatCurrency, formatStatus } from "@/lib/utils";
import type { Order } from "@/types/order";

export default function PurchasesPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function load() {
      try {
        setOrders(await orderApi.getMine());
      } catch (error) {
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

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">Tài khoản</p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">
          Đơn mua
        </h1>
      </div>

      {loading ? (
        <div className="neo-card p-6 font-black">{VI.COMMON.LOADING}</div>
      ) : null}

      {!loading && orders.length === 0 ? (
        <div className="neo-card bg-white p-8 text-center">
          <h2 className="text-2xl font-black uppercase text-black">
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
                <p className="text-xl font-black uppercase text-black">
                  {order.orderNumber}
                </p>
                <p className="mt-1 text-sm font-semibold text-muted">
                  {new Date(order.createdAt).toLocaleString("vi-VN")}
                </p>
              </div>
              <span className="w-fit border-2 border-black bg-acid px-3 py-1 text-sm font-black uppercase shadow-brutal-sm">
                {formatStatus(order.status)}
              </span>
            </div>
            <div className="mt-4 grid gap-3">
              {order.items.map((item) => (
                <div
                  key={item.id}
                  className="flex justify-between gap-4 border-2 border-black bg-paper p-3 shadow-brutal-sm"
                >
                  <div>
                    <p className="font-black text-black">{item.productTitle}</p>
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
      <Toast message={message} type="error" />
    </div>
  );
}
