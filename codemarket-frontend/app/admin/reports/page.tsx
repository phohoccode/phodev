'use client';

import { useEffect, useMemo, useState } from 'react';
import { AdminStatCard } from '@/components/admin/admin-stat-card';
import { StatusBadge } from '@/components/admin/status-badge';
import { Toast } from '@/components/ui/toast';
import { adminApi } from '@/lib/admin';
import { formatCompactCurrency, formatCurrency } from '@/lib/utils';
import type { AdminReport, AuditLog } from '@/types/admin';

export default function AdminReportsPage() {
  const [report, setReport] = useState<AdminReport | null>(null);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [message, setMessage] = useState('');

  const maxRevenue = useMemo(() => Math.max(1, ...(report?.monthlyRevenue ?? []).map((item) => item.revenue)), [report]);

  useEffect(() => {
    Promise.all([adminApi.reports(), adminApi.auditLogs()])
      .then(([nextReport, nextLogs]) => { setReport(nextReport); setLogs(nextLogs.items); })
      .catch((error) => setMessage(error instanceof Error ? error.message : 'Không thể tải báo cáo'));
  }, []);

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">Bảng quản trị</p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">Báo cáo</h1>
      </div>

      <div className="grid gap-4 md:grid-cols-5">
        <AdminStatCard label="Người dùng" value={report?.users ?? 0} tone="yellow" />
        <AdminStatCard label="Người bán" value={report?.sellers ?? 0} tone="blue" />
        <AdminStatCard label="Sản phẩm" value={report?.products ?? 0} tone="pink" />
        <AdminStatCard label="Đơn hàng" value={report?.orders ?? 0} tone="green" />
        <AdminStatCard label="Doanh thu" value={formatCurrency(report?.totalRevenue ?? 0)} tone="yellow" />
      </div>

      <section className="mt-6 neo-card bg-white p-5">
        <h2 className="border-b-2 border-black pb-3 text-2xl font-black uppercase text-black">Doanh thu theo tháng</h2>
        <div className="mt-5 grid gap-3">
          {(report?.monthlyRevenue ?? []).map((item) => (
            <div key={item.month} className="grid min-w-0 gap-2 sm:grid-cols-[120px_minmax(0,1fr)_140px] sm:items-center">
              <p className="truncate font-black uppercase text-black" title={item.month}>{item.month}</p>
              <div className="h-8 border-2 border-black bg-paper">
                <div className="h-full bg-acid" style={{ width: `${Math.max(4, (item.revenue / maxRevenue) * 100)}%` }} />
              </div>
              <p className="font-black tracking-tight text-black tabular-nums sm:text-right" title={formatCurrency(item.revenue)}>{formatCompactCurrency(item.revenue)}</p>
            </div>
          ))}
          {!report?.monthlyRevenue.length ? <p className="font-black uppercase text-muted">Chưa có dữ liệu doanh thu</p> : null}
        </div>
      </section>

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="neo-card bg-white p-5">
          <h2 className="border-b-2 border-black pb-3 text-2xl font-black uppercase text-black">Sản phẩm bán chạy</h2>
          <div className="mt-4 grid gap-3">
            {(report?.topProducts ?? []).map((product) => (
              <div key={product.id} className="min-w-0 border-2 border-black bg-paper p-3 shadow-brutal-sm">
                <p className="line-clamp-2 break-words font-black text-black" title={product.title}>{product.title}</p>
                <p className="text-sm font-semibold text-muted">{product.salesCount} lượt bán</p>
              </div>
            ))}
            {!report?.topProducts.length ? <p className="font-black uppercase text-muted">Chưa có dữ liệu sản phẩm</p> : null}
          </div>
        </div>

        <div className="neo-card bg-white p-5">
          <h2 className="border-b-2 border-black pb-3 text-2xl font-black uppercase text-black">Nhật ký quản trị</h2>
          <div className="mt-4 grid gap-3">
            {logs.map((log) => (
              <div key={log.id} className="min-w-0 border-2 border-black bg-paper p-3 shadow-brutal-sm">
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 break-words font-black uppercase text-black" title={log.action}>{log.action}</p>
                  <StatusBadge value={log.entityType} />
                </div>
                <p className="mt-2 text-sm font-semibold text-muted">{log.actor?.email ?? 'hệ thống'} - {new Date(log.createdAt).toLocaleString()}</p>
              </div>
            ))}
            {!logs.length ? <p className="font-black uppercase text-muted">Chưa có nhật ký</p> : null}
          </div>
        </div>
      </section>

      <Toast message={message} type="error" />
    </div>
  );
}
