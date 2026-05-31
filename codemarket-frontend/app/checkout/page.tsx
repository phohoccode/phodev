"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { Button, buttonClassName } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { emitCartChanged } from "@/lib/cart-state";
import { cartApi, orderApi, paymentApi } from "@/lib/commerce";
import { formatCurrency } from "@/lib/utils";
import type { Cart, Order, PaymentMethod } from "@/types/order";

export default function CheckoutPage() {
  const [cart, setCart] = useState<Cart | null>(null);
  const [method, setMethod] = useState<PaymentMethod>("mock");
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  useEffect(() => {
    async function load() {
      try {
        setCart(await cartApi.getCart());
      } catch (error) {
        setToastType("error");
        setMessage(error instanceof Error ? error.message : "Không thể tải trang thanh toán.");
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, []);

  async function confirmPayment() {
    setPaying(true);
    setMessage("");

    try {
      const order = await orderApi.createFromCart();
      await paymentApi.payMock(order.id, true);
      const paidOrder = await orderApi.getOne(order.id);
      setCreatedOrder(paidOrder);
      setCart(null);
      emitCartChanged(null);
      setToastType("success");
      setMessage("Thanh toán thành công.");
    } catch (error) {
      setToastType("error");
      setMessage(error instanceof Error ? error.message : "Thanh toán thất bại.");
    } finally {
      setPaying(false);
      window.setTimeout(() => setMessage(""), 2600);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="neo-panel mb-6 bg-acid p-6">
        <p className="text-sm font-black uppercase text-black">Thanh toán</p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">Thanh toán thử nghiệm</h1>
      </div>

      {loading ? <div className="neo-card p-6 font-black">Đang tải...</div> : null}

      {createdOrder ? (
        <div className="neo-card bg-white p-8 text-center">
          <CheckCircle2 className="mx-auto h-16 w-16 fill-grass text-black" />
          <h2 className="mt-4 text-3xl font-black uppercase text-black">Đã thanh toán</h2>
          <p className="mt-2 font-semibold text-muted">
            Đơn hàng {createdOrder.orderNumber} đã được thanh toán.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/dashboard/purchases" className={buttonClassName("secondary")}>
              Đơn mua
            </Link>
            <Link href="/dashboard/downloads" className={buttonClassName("yellow")}>
              Tải xuống
            </Link>
          </div>
        </div>
      ) : null}

      {!loading && !createdOrder && (!cart || cart.items.length === 0) ? (
        <div className="neo-card bg-white p-8 text-center">
          <h2 className="text-2xl font-black uppercase text-black">Không có gì để thanh toán</h2>
          <Link href="/products" className={buttonClassName("yellow", "mt-5")}>
            Xem sản phẩm
          </Link>
        </div>
      ) : null}

      {!loading && !createdOrder && cart && cart.items.length > 0 ? (
        <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="neo-card bg-white p-5">
            <h2 className="border-b-2 border-black pb-3 text-2xl font-black uppercase text-black">Tóm tắt đơn hàng</h2>
            <div className="mt-4 grid gap-3">
              {cart.items.map((item) => (
                <div key={item.id} className="flex min-w-0 justify-between gap-4 border-2 border-black bg-paper p-3 shadow-brutal-sm">
                  <div className="min-w-0">
                    <p className="line-clamp-2 break-words font-black text-black" title={item.product.title}>{item.product.title}</p>
                    <p className="text-sm font-semibold text-muted">x{item.quantity}</p>
                  </div>
                  <p className="shrink-0 text-right font-black tracking-tight text-black tabular-nums" title={formatCurrency(item.lineTotal)}>{formatCurrency(item.lineTotal)}</p>
                </div>
              ))}
            </div>
          </section>

          <aside className="neo-card h-fit bg-white p-5">
            <label className="grid gap-2">
              <span className="neo-label">Phương thức thanh toán</span>
              <select value={method} onChange={(event) => setMethod(event.target.value as PaymentMethod)} className="neo-select">
                <option value="mock">Thanh toán giả lập</option>
              </select>
            </label>
            <div className="mt-5 flex min-w-0 justify-between gap-3 text-xl font-black">
              <span>Tổng cộng</span>
              <span className="min-w-0 break-words text-right tracking-tight tabular-nums" title={formatCurrency(cart.subtotal)}>{formatCurrency(cart.subtotal)}</span>
            </div>
            <Button type="button" variant="pink" className="mt-5 w-full" disabled={paying || method !== "mock"} onClick={confirmPayment}>
              {paying ? "Đang xử lý..." : "Xác nhận thanh toán"}
            </Button>
          </aside>
        </div>
      ) : null}

      <Toast message={message} type={toastType} />
    </div>
  );
}
