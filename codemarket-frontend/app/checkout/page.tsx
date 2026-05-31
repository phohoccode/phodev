'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import { Button, buttonClassName } from '@/components/ui/button';
import { Toast } from '@/components/ui/toast';
import { cartApi, orderApi, paymentApi } from '@/lib/commerce';
import { formatCurrency } from '@/lib/utils';
import type { Cart, Order, PaymentMethod } from '@/types/order';

export default function CheckoutPage() {
  const [cart, setCart] = useState<Cart | null>(null);
  const [method, setMethod] = useState<PaymentMethod>('mock');
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [message, setMessage] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error'>('success');

  useEffect(() => {
    async function load() {
      try {
        setCart(await cartApi.getCart());
      } catch (error) {
        setToastType('error');
        setMessage(error instanceof Error ? error.message : 'Khong the tai checkout.');
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, []);

  async function confirmPayment() {
    setPaying(true);
    setMessage('');

    try {
      const order = await orderApi.createFromCart();
      await paymentApi.payMock(order.id, true);
      const paidOrder = await orderApi.getOne(order.id);
      setCreatedOrder(paidOrder);
      setCart(null);
      setToastType('success');
      setMessage('Thanh toan gia lap thanh cong.');
    } catch (error) {
      setToastType('error');
      setMessage(error instanceof Error ? error.message : 'Checkout that bai.');
    } finally {
      setPaying(false);
      window.setTimeout(() => setMessage(''), 2600);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="neo-panel mb-6 bg-acid p-6">
        <p className="text-sm font-black uppercase text-black">Checkout</p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">Mock payment</h1>
      </div>

      {loading ? <div className="neo-card p-6 font-black">Loading checkout...</div> : null}

      {createdOrder ? (
        <div className="neo-card bg-white p-8 text-center">
          <CheckCircle2 className="mx-auto h-16 w-16 fill-grass text-black" />
          <h2 className="mt-4 text-3xl font-black uppercase text-black">Paid</h2>
          <p className="mt-2 font-semibold text-muted">Order {createdOrder.orderNumber} is paid.</p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/dashboard/purchases" className={buttonClassName('secondary')}>
              Purchases
            </Link>
            <Link href="/dashboard/downloads" className={buttonClassName('yellow')}>
              Downloads
            </Link>
          </div>
        </div>
      ) : null}

      {!loading && !createdOrder && (!cart || cart.items.length === 0) ? (
        <div className="neo-card bg-white p-8 text-center">
          <h2 className="text-2xl font-black uppercase text-black">Nothing to checkout</h2>
          <Link href="/products" className={buttonClassName('yellow', 'mt-5')}>
            Browse products
          </Link>
        </div>
      ) : null}

      {!loading && !createdOrder && cart && cart.items.length > 0 ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <section className="neo-card bg-white p-5">
            <h2 className="border-b-2 border-black pb-3 text-2xl font-black uppercase text-black">Order summary</h2>
            <div className="mt-4 grid gap-3">
              {cart.items.map((item) => (
                <div key={item.id} className="flex justify-between gap-4 border-2 border-black bg-paper p-3 shadow-brutal-sm">
                  <div>
                    <p className="font-black text-black">{item.product.title}</p>
                    <p className="text-sm font-semibold text-muted">x{item.quantity}</p>
                  </div>
                  <p className="font-black text-black">{formatCurrency(item.lineTotal)}</p>
                </div>
              ))}
            </div>
          </section>

          <aside className="neo-card h-fit bg-white p-5">
            <label className="grid gap-2">
              <span className="neo-label">Payment method</span>
              <select value={method} onChange={(event) => setMethod(event.target.value as PaymentMethod)} className="neo-select">
                <option value="mock">Mock payment</option>
              </select>
            </label>
            <div className="mt-5 flex justify-between text-xl font-black">
              <span>Total</span>
              <span>{formatCurrency(cart.subtotal)}</span>
            </div>
            <Button type="button" variant="pink" className="mt-5 w-full" disabled={paying || method !== 'mock'} onClick={confirmPayment}>
              {paying ? 'Processing...' : 'Confirm payment'}
            </Button>
          </aside>
        </div>
      ) : null}

      <Toast message={message} type={toastType} />
    </div>
  );
}
