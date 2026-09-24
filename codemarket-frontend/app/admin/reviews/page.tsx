"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff, Trash2 } from "lucide-react";
import {
  AdminFilterField,
  AdminListToolbar,
  adminFilterControlClassName,
} from "@/components/admin/admin-list-toolbar";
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
import { getUserFacingErrorMessage } from "@/lib/api";
import type { AdminReview } from "@/types/admin";

type PendingAction = {
  id: string;
  title: string;
  description: string;
  confirmText: string;
  variant?: "default" | "danger";
  fn: () => Promise<unknown>;
  ok: string;
  failure: string;
};

export default function AdminReviewsPage() {
  const [items, setItems] = useState<AdminReview[]>([]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"visible" | "hidden" | "">("");
  const appliedQRef = useRef("");
  const appliedStatusRef = useRef<"visible" | "hidden" | "">("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(
    null,
  );

  async function load(
    nextPage = meta.page,
    nextQ = appliedQRef.current,
    nextStatus = appliedStatusRef.current,
  ) {
    try {
      setLoading(true);
      setLoadError("");
      const result = await adminApi.reviews({
        q: nextQ.trim() || undefined,
        status: nextStatus || undefined,
        page: nextPage,
      });
      setItems(result.items);
      setMeta(pageMeta(result));
    } catch (error) {
      setLoadError(
        getUserFacingErrorMessage(error, "Không thể tải đánh giá."),
      );
      setToastType("error");
      setMessage(
        getUserFacingErrorMessage(error, "Không thể tải đánh giá."),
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
      setMessage(getUserFacingErrorMessage(error, pendingAction.failure));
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
      failure:
        review.status === "visible"
          ? "Không thể ẩn đánh giá. Vui lòng thử lại."
          : "Không thể hiện đánh giá. Vui lòng thử lại.",
    });
  };

  useEffect(() => {
    void load(1);
  }, []);

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    appliedQRef.current = q.trim();
    appliedStatusRef.current = status;
    void load(1, appliedQRef.current, appliedStatusRef.current);
  }

  function resetFilters() {
    setQ("");
    setStatus("");
    appliedQRef.current = "";
    appliedStatusRef.current = "";
    void load(1);
  }

  return (
    <div>
      <AdminPageHeader
        title="Đánh giá"
        description="Quản lý đánh giá sản phẩm từ khách hàng"
        toolbar={
          <AdminListToolbar
            onSubmit={submitFilters}
            onReset={resetFilters}
            canReset={Boolean(q.trim() || status)}
            loading={loading}
          >
            <AdminFilterField
              label="Tìm kiếm"
              className="min-w-0 flex-1 basis-full"
            >
              <Input
                value={q}
                onChange={(event) => setQ(event.target.value)}
                placeholder="Nội dung, sản phẩm, email..."
                aria-label="Tìm đánh giá"
              />
            </AdminFilterField>
            <AdminFilterField label="Trạng thái">
              <select
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as "visible" | "hidden" | "")
                }
                className={adminFilterControlClassName}
                aria-label="Lọc trạng thái đánh giá"
              >
                <option value="">Tất cả trạng thái</option>
                <option value="visible">Đang hiển thị</option>
                <option value="hidden">Đã ẩn</option>
              </select>
            </AdminFilterField>
          </AdminListToolbar>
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
            {q.trim() || status
              ? "Không tìm thấy kết quả phù hợp."
              : "Không có đánh giá nào."}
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
                        failure: "Không thể xóa đánh giá. Vui lòng thử lại.",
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
      <AdminPagination
        {...meta}
        disabled={loading}
        onPageChange={(page) => load(page)}
      />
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
