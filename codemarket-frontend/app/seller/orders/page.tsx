'use client';

import { useEffect, useState } from 'react';
import { Toast } from '@/components/ui/toast';
import { sellerApi } from '@/lib/seller';
import { formatCurrency } from '@/lib/utils';
import type { SellerOrder } from '@/types/seller';

export default function SellerOrdersPage() {
  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [message, setMessage] = useState('');

  useEffect(() => {
    async function load() {
      try {
        setOrders(await sellerApi.getOrders());
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Khong the tai don hang.');
      }
    }

    void load();
  }, []);

  return (
    <div>
      <div className="neo-panel mb-6 bg-grass p-6">
        <p className="text-sm font-black uppercase text-black">Seller orders</p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">Orders</h1>
      </div>

      <div className="grid gap-4">
        {orders.map((order) => (
          <article key={order.id} className="neo-card bg-white p-5">
            <div className="flex flex-col justify-between gap-4 border-b-2 border-black pb-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-xl font-black uppercase text-black">{order.orderNumber}</p>
                <p className="text-sm font-semibold text-muted">
                  {order.user?.email ?? 'Buyer'} · {new Date(order.createdAt).toLocaleString('vi-VN')}
                </p>
              </div>
              <span className="w-fit border-2 border-black bg-acid px-3 py-1 text-sm font-black uppercase shadow-brutal-sm">
                {order.status}
              </span>
            </div>
            <div className="mt-4 grid gap-3">
              {order.items.map((item) => (
                <div key={item.id} className="flex justify-between gap-4 border-2 border-black bg-paper p-3 shadow-brutal-sm">
                  <div>
                    <p className="font-black text-black">{item.productTitle}</p>
                    <p className="text-sm font-semibold text-muted">x{item.quantity}</p>
                  </div>
                  <p className="font-black text-black">{formatCurrency(item.totalPrice)}</p>
                </div>
              ))}
            </div>
            <p className="mt-4 text-lg font-black text-black">Seller total: {formatCurrency(order.total)}</p>
          </article>
        ))}
        {orders.length === 0 ? (
          <div className="neo-card bg-white p-8 text-center font-black uppercase text-muted">No seller orders</div>
        ) : null}
      </div>
      <Toast message={message} type="error" />
    </div>
  );
}
