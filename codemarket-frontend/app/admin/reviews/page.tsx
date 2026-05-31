"use client";

import { useEffect, useState } from "react";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import type { AdminReview } from "@/types/admin";

export default function AdminReviewsPage() {
  const [items, setItems] = useState<AdminReview[]>([]);
  const [q, setQ] = useState("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);
  
  async function load(nextPage = meta.page) {
    try {
      setLoading(true);
      const result = await adminApi.reviews({ q, page: nextPage });
      setItems(result.items);
      setMeta(pageMeta(result));
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error ? error.message : "Không thể tải đánh giá",
      );
    } finally {
      setLoading(false);
    }
  }
  async function action(id: string, fn: () => Promise<unknown>, ok: string) {
    if (!window.confirm("Xác nhận thao tác?")) return;
    try {
      setActionId(id);
      await fn();
      setToastType("success");
      setMessage(ok);
      await load();
    } catch (error) {
      setToastType("error");
      setMessage(error instanceof Error ? error.message : "Thao tác thất bại");
    } finally {
      setActionId(null);
    }
  }
  useEffect(() => {
    void load(1);
  }, []);
  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <h1 className="text-4xl font-black uppercase text-black">Đánh giá</h1>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm nội dung đánh giá"
          />
          <Button type="button" onClick={() => load(1)}>
            Tìm kiếm
          </Button>
        </div>
      </div>
      {loading ? (
        <div className="neo-card bg-white p-6 font-black uppercase">
          Đang tải đánh giá...
        </div>
      ) : null}
      <div className="grid gap-4">
        {!loading &&
          items.map((r) => (
            <article key={r.id} className="neo-card bg-white p-5">
              <div className="flex flex-col justify-between gap-3 border-b-2 border-black pb-3 sm:flex-row">
                <div>
                  <p className="font-black">{r.product.title}</p>
                  <p className="text-sm font-semibold text-muted">
                    {r.user.email} - {r.rating}/5
                  </p>
                </div>
                <StatusBadge value={r.status} />
              </div>
              <p className="mt-3 font-semibold">{r.content ?? "-"}</p>
              <div className="mt-4 flex gap-2">
                <Button
                  type="button"
                  variant="yellow"
                  disabled={actionId === r.id}
                  onClick={() =>
                    action(r.id, () => adminApi.hideReview(r.id), "Đã ẩn")
                  }
                >
                  Ẩn
                </Button>
                <Button
                  type="button"
                  variant="pink"
                  disabled={actionId === r.id}
                  onClick={() =>
                    action(r.id, () => adminApi.deleteReview(r.id), "Đã xóa")
                  }
                >
                  Xóa
                </Button>
              </div>
            </article>
          ))}
      </div>
      <AdminPagination {...meta} onPageChange={load} />
      <Toast message={message} type={toastType} />
    </div>
  );
}
