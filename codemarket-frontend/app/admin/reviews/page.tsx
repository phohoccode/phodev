"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff, Loader2, Search, Trash2 } from "lucide-react";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import type { AdminReview } from "@/types/admin";

type PendingAction = {
  id: string;
  title: string;
  description: string;
  confirmText: string;
  variant?: "default" | "danger";
  fn: () => Promise<unknown>;
  ok: string;
};

export default function AdminReviewsPage() {
  const [items, setItems] = useState<AdminReview[]>([]);
  const [q, setQ] = useState("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(
    null,
  );

  async function load(nextPage = meta.page) {
    try {
      setLoading(true);
      setLoadError("");
      const result = await adminApi.reviews({ q, page: nextPage });
      setItems(result.items);
      setMeta(pageMeta(result));
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "Không thể tải đánh giá.",
      );
      setToastType("error");
      setMessage(
        error instanceof Error ? error.message : "Không thể tải đánh giá",
      );
    } finally {
      setLoading(false);
    }
  }

  async function runPendingAction() {
    if (!pendingAction) return;
    try {
      setActionId(pendingAction.id);
      await pendingAction.fn();
      setToastType("success");
      setMessage(pendingAction.ok);
      setPendingAction(null);
      await load();
    } catch (error) {
      setToastType("error");
      setMessage(error instanceof Error ? error.message : "Thao tác thất bại");
    } finally {
      setActionId(null);
    }
  }

  const handleToggleReviewStatus = (review: AdminReview) => {
    setPendingAction({
      id: review.id,
      title: review.status === "visible" ? "Ẩn đánh giá" : "Hiện đánh giá",
      description:
        review.status === "visible"
          ? "Ẩn đánh giá này khỏi trang sản phẩm?"
          : "Hiện đánh giá này trên trang sản phẩm?",
      confirmText: review.status === "visible" ? "Ẩn" : "Hiện",
      variant: review.status === "visible" ? "danger" : "default",
      fn: () =>
        review.status === "visible"
          ? adminApi.hideReview(review.id)
          : adminApi.showReview(review.id),
      ok: review.status === "visible" ? "Đã ẩn đánh giá" : "Đã hiện đánh giá",
    });
  };

  useEffect(() => {
    void load(1);
  }, []);

  return (
    <div>
      <AdminPageHeader
        title="Đánh giá"
        description="Quản lý đánh giá sản phẩm từ khách hàng"
        toolbar={
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm nội dung đánh giá"
            />
            <Button type="button" disabled={loading} onClick={() => load(1)}>
              {loading ? (
                <Loader2
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 animate-spin"
                />
              ) : (
                <Search aria-hidden="true" className="h-4 w-4 shrink-0" />
              )}
              {loading ? "Đang tìm..." : "Tìm kiếm"}
            </Button>
          </div>
        }
      />

      {loading && items.length === 0 ? (
        <AdminLoadingState label="ĐANG TẢI ĐÁNH GIÁ..." />
      ) : null}
      {!loading && loadError && items.length === 0 ? (
        <AdminErrorState
          message="Không thể tải đánh giá. Vui lòng thử lại."
          onRetry={() => void load(meta.page)}
        />
      ) : null}
      {!loading && !loadError && items.length === 0 ? (
        <div className="neo-card bg-white p-6">
          <p className="font-black uppercase text-black">
            Không có đánh giá nào.
          </p>
        </div>
      ) : null}

      <div className="grid gap-4">
        {items.map((r) => (
          <article key={r.id} className="neo-card bg-white p-5">
            <div className="flex flex-col items-start justify-between gap-3 border-b-2 border-black pb-3 sm:flex-row">
              <div className="min-w-0">
                <p
                  className="line-clamp-2 break-words font-black"
                  title={r.product.title}
                >
                  {r.product.title}
                </p>
                <p className="break-all text-sm font-semibold text-muted">
                  {r.user.email} - {r.rating}/5
                </p>
              </div>
              <StatusBadge value={r.status} domain="review" />
            </div>
            <p className="mt-3 break-words font-semibold">{r.content ?? "-"}</p>
            <div className="mt-4 flex items-center gap-2">
              <Button
                type="button"
                variant={r.status === "visible" ? "secondary" : "primary"}
                disabled={actionId === r.id}
                onClick={() => handleToggleReviewStatus(r)}
              >
                {r.status === "visible" ? (
                  <EyeOff aria-hidden="true" className="h-4 w-4 shrink-0" />
                ) : (
                  <Eye aria-hidden="true" className="h-4 w-4 shrink-0" />
                )}
                {r.status === "visible" ? "Ẩn" : "Hiện"}
              </Button>
              <ActionMenu
                label={`Thao tác với đánh giá của ${r.user.email}`}
                disabled={actionId === r.id}
                items={[
                  {
                    key: "delete",
                    label: "Xóa đánh giá",
                    icon: (
                      <Trash2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                    ),
                    destructive: true,
                    onSelect: () =>
                      setPendingAction({
                        id: r.id,
                        title: "Xóa đánh giá",
                        description: "Bạn có chắc muốn xóa đánh giá này không?",
                        confirmText: "Xóa",
                        variant: "danger",
                        fn: () => adminApi.deleteReview(r.id),
                        ok: "Đã xóa",
                      }),
                  },
                ]}
              />
            </div>
          </article>
        ))}
      </div>

      {loading && items.length > 0 ? (
        <p
          className="mt-3 text-sm font-black uppercase text-muted"
          role="status"
        >
          Đang cập nhật đánh giá...
        </p>
      ) : null}
      <AdminPagination {...meta} disabled={loading} onPageChange={load} />
      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.title ?? ""}
        description={pendingAction?.description ?? ""}
        confirmText={pendingAction?.confirmText}
        cancelText="Hủy"
        variant={pendingAction?.variant}
        loading={Boolean(actionId)}
        onConfirm={runPendingAction}
        onClose={() => setPendingAction(null)}
      />
      <Toast message={message} type={toastType} />
    </div>
  );
}
