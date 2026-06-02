'use client';

import { useEffect, useState } from 'react';
import { Banknote, Package, ReceiptText, Store, Users } from 'lucide-react';
import { AdminStatCard } from '@/components/admin/admin-stat-card';
import { Toast } from '@/components/ui/toast';
import { adminApi } from '@/lib/admin';
import { formatCurrency } from '@/lib/utils';
import type { AdminReport } from '@/types/admin';

export default function AdminOverviewPage() {
  const [report, setReport] = useState<AdminReport | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    adminApi.reports().then(setReport).catch((error) => setMessage(error instanceof Error ? error.message : 'Không thể tải báo cáo quản trị'));
  }, []);

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">Bảng quản trị</p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">Tổng quan</h1>
      </div>
      <div className="grid gap-4 md:grid-cols-5">
        <AdminStatCard label="Người dùng" value={report?.users ?? 0} tone="yellow" icon={Users} />
        <AdminStatCard label="Người bán" value={report?.sellers ?? 0} tone="blue" icon={Store} />
        <AdminStatCard label="Sản phẩm" value={report?.products ?? 0} tone="pink" icon={Package} />
        <AdminStatCard label="Đơn hàng" value={report?.orders ?? 0} tone="green" icon={ReceiptText} />
        <AdminStatCard label="Doanh thu" value={formatCurrency(report?.totalRevenue ?? 0)} tone="yellow" icon={Banknote} />
      </div>
      <div className="mt-6 neo-card bg-white p-5">
        <h2 className="border-b-2 border-black pb-3 text-2xl font-black uppercase text-black">Sản phẩm bán chạy</h2>
        <div className="mt-4 grid gap-3">
          {(report?.topProducts ?? []).map((product) => (
            <div key={product.id} className="border-2 border-black bg-paper p-3 shadow-brutal-sm">
              <p className="font-black text-black">{product.title}</p>
              <p className="text-sm font-semibold text-muted">{product.salesCount} lượt bán</p>
            </div>
          ))}
        </div>
      </div>
      <Toast message={message} type="error" />
    </div>
  );
}
