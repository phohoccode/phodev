'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { buttonClassName } from '@/components/ui/button';
import { Toast } from '@/components/ui/toast';
import { sellerApi } from '@/lib/seller';
import { formatCurrency, formatStatus } from '@/lib/utils';
import type { SellerOrder } from '@/types/seller';

export default function SellerOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const [order, setOrder] = useState<SellerOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  useEffect(() => {
    async function load() {
      try {
        setOrder(await sellerApi.getOrder(params.id));
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Không thể tải chi tiết đơn hàng.');
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, [params.id]);

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">Đơn hàng người bán</p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">Chi tiết đơn hàng</h1>
      </div>

      {loading ? <div className="neo-card bg-white p-6 font-black uppercase">Đang tải đơn hàng...</div> : null}

      {!loading && !order ? (
        <div className="neo-card bg-white p-8 text-center font-black uppercase text-muted">Không tìm thấy đơn hàng</div>
      ) : null}

      {order ? (
        <article className="neo-card bg-white p-5">
          <div className="flex flex-col justify-between gap-4 border-b-2 border-black pb-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-2xl font-black uppercase text-black">{order.orderNumber}</p>
              <p className="text-sm font-semibold text-muted">
                {order.user?.email ?? 'Người mua'} - {new Date(order.createdAt).toLocaleString('vi-VN')}
              </p>
            </div>
            <span className="w-fit border-2 border-black bg-acid px-3 py-1 text-sm font-black uppercase shadow-brutal-sm">
              {formatStatus(order.status)}
            </span>
          </div>

          <div className="mt-4 grid gap-3">
            {order.items.map((item) => (
              <div key={item.id} className="grid gap-3 border-2 border-black bg-paper p-3 shadow-brutal-sm sm:grid-cols-[1fr_100px_140px] sm:items-center">
                <div>
                  <p className="font-black text-black">{item.productTitle}</p>
                  <p className="text-sm font-semibold text-muted">{item.productSlug}</p>
                </div>
                <p className="font-black text-black">x{item.quantity}</p>
                <p className="font-black text-black">{formatCurrency(item.totalPrice)}</p>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-col justify-between gap-3 border-t-2 border-black pt-4 sm:flex-row sm:items-center">
            <Link href="/seller/orders" className={buttonClassName('secondary', 'h-10')}>
              Quay lại
            </Link>
            <p className="text-xl font-black text-black">Tổng của người bán: {formatCurrency(order.total)}</p>
          </div>
        </article>
      ) : null}

      <Toast message={message} type="error" />
    </div>
  );
}
