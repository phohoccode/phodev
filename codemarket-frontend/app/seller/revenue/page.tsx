'use client';

import { useEffect, useState } from 'react';
import { SellerStatCard } from '@/components/seller/seller-stat-card';
import { Toast } from '@/components/ui/toast';
import { sellerApi } from '@/lib/seller';
import { formatCurrency } from '@/lib/utils';
import type { SellerRevenue } from '@/types/seller';

export default function SellerRevenuePage() {
  const [revenue, setRevenue] = useState<SellerRevenue | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    async function load() {
      try {
        setRevenue(await sellerApi.getRevenue());
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Khong the tai doanh thu.');
      }
    }

    void load();
  }, []);

  const maxRevenue = Math.max(...(revenue?.monthlyRevenue.map((item) => item.revenue) ?? [1]), 1);

  return (
    <div>
      <div className="neo-panel mb-6 bg-cyber p-6">
        <p className="text-sm font-black uppercase text-black">Seller revenue</p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">Revenue</h1>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <SellerStatCard label="Total revenue" value={formatCurrency(revenue?.totalRevenue ?? 0)} tone="pink" />
        <SellerStatCard label="Total sales" value={revenue?.totalSales ?? 0} tone="yellow" />
        <SellerStatCard label="Order items" value={revenue?.orderItemCount ?? 0} tone="green" />
      </div>

      <div className="mt-6 neo-card bg-white p-5">
        <h2 className="border-b-2 border-black pb-3 text-2xl font-black uppercase text-black">Monthly chart</h2>
        <div className="mt-5 grid gap-3">
          {(revenue?.monthlyRevenue ?? []).map((item) => (
            <div key={item.month} className="grid gap-2 sm:grid-cols-[90px_1fr_140px] sm:items-center">
              <span className="font-black text-black">{item.month}</span>
              <div className="h-8 border-2 border-black bg-paper">
                <div className="h-full border-r-2 border-black bg-acid" style={{ width: `${Math.max(8, (item.revenue / maxRevenue) * 100)}%` }} />
              </div>
              <span className="font-black text-black">{formatCurrency(item.revenue)}</span>
            </div>
          ))}
          {!revenue?.monthlyRevenue.length ? <p className="font-semibold text-muted">No paid revenue yet.</p> : null}
        </div>
      </div>

      <div className="mt-6 neo-card bg-white p-5">
        <h2 className="border-b-2 border-black pb-3 text-2xl font-black uppercase text-black">Best sellers</h2>
        <div className="mt-4 grid gap-3">
          {(revenue?.topProducts ?? []).map((product) => (
            <div key={product.productId} className="border-2 border-black bg-paper p-3 shadow-brutal-sm">
              <p className="font-black text-black">{product.title}</p>
              <p className="text-sm font-semibold text-muted">
                {product.sales} sales · {formatCurrency(product.revenue)}
              </p>
            </div>
          ))}
        </div>
      </div>
      <Toast message={message} type="error" />
    </div>
  );
}
