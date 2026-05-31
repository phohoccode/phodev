'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { buttonClassName } from '@/components/ui/button';
import { Toast } from '@/components/ui/toast';
import { SellerStatCard } from '@/components/seller/seller-stat-card';
import { sellerApi } from '@/lib/seller';
import { formatCurrency } from '@/lib/utils';
import type { SellerProduct, SellerRevenue } from '@/types/seller';

export default function SellerOverviewPage() {
  const [products, setProducts] = useState<SellerProduct[]>([]);
  const [revenue, setRevenue] = useState<SellerRevenue | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const [productData, revenueData] = await Promise.all([
          sellerApi.getProducts(),
          sellerApi.getRevenue(),
        ]);
        setProducts(productData);
        setRevenue(revenueData);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Khong the tai seller dashboard.');
      }
    }

    void load();
  }, []);

  return (
    <div>
      <div className="neo-panel mb-6 bg-acid p-6">
        <p className="text-sm font-black uppercase text-black">Seller center</p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">Overview</h1>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <SellerStatCard label="Products" value={products.length} tone="yellow" />
        <SellerStatCard label="Sales" value={revenue?.totalSales ?? 0} tone="blue" />
        <SellerStatCard label="Revenue" value={formatCurrency(revenue?.totalRevenue ?? 0)} tone="pink" />
        <SellerStatCard label="Order items" value={revenue?.orderItemCount ?? 0} tone="green" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="neo-card bg-white p-5">
          <h2 className="border-b-2 border-black pb-3 text-2xl font-black uppercase text-black">Top products</h2>
          <div className="mt-4 grid gap-3">
            {(revenue?.topProducts ?? []).map((product) => (
              <div key={product.productId} className="border-2 border-black bg-paper p-3 shadow-brutal-sm">
                <p className="font-black text-black">{product.title}</p>
                <p className="text-sm font-semibold text-muted">
                  {product.sales} sales · {formatCurrency(product.revenue)}
                </p>
              </div>
            ))}
            {!revenue?.topProducts.length ? <p className="font-semibold text-muted">No paid sales yet.</p> : null}
          </div>
        </div>
        <div className="neo-card bg-white p-5">
          <h2 className="border-b-2 border-black pb-3 text-2xl font-black uppercase text-black">Next action</h2>
          <p className="mt-4 text-sm font-semibold leading-6 text-muted">
            Create or update products, upload preview images and protected source files, then submit for approval.
          </p>
          <Link href="/seller/products/create" className={buttonClassName('pink', 'mt-5')}>
            Create product
          </Link>
        </div>
      </div>
      <Toast message={message} type="error" />
    </div>
  );
}
