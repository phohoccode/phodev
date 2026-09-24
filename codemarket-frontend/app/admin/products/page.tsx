"use client";

import Link from "next/link";
import type { FormEvent } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  FileArchive,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  AdminFilterField,
  AdminListToolbar,
  adminFilterControlClassName,
} from "@/components/admin/admin-list-toolbar";
import { useEffect, useRef, useState } from "react";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button, buttonClassName } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { getUserFacingErrorMessage } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import { getProductStatusLabel } from "@/lib/i18n/status-mapper";
import type { AdminProduct } from "@/types/admin";
import { VI } from "@/lib/i18n/vi";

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

export default function AdminProductsPage() {
  const [items, setItems] = useState<AdminProduct[]>([]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<AdminProduct["status"] | "">("");
  const appliedQRef = useRef("");
  const appliedStatusRef = useRef<AdminProduct["status"] | "">("");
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
      const result = await adminApi.products({
        q: nextQ.trim() || undefined,
        status: nextStatus || undefined,
        page: nextPage,
      });
      setItems(result.items);
      setMeta(pageMeta(result));
    } catch (error) {
      setLoadError(
        getUserFacingErrorMessage(error, "Không thể tải danh sách sản phẩm."),
      );
      setToastType("error");
      setMessage(getUserFacingErrorMessage(error, "Không thể tải sản phẩm."));
    } finally {
      setLoading(false);
    }
  }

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
      setMessage(
        getUserFacingErrorMessage(error, pendingAction.failure),
      );
    } finally {
      setActionId(null);
    }
  }

  const handleToggleProductVisibility = (
    id: string,
    title: string,
    status: AdminProduct["status"],
  ) => {
    const isHidden = status === "hidden" || status === "admin_hidden";
    setPendingAction({
      id: id,
      title: isHidden ? "Khôi phục sản phẩm" : "Ẩn sản phẩm",
      description: `${isHidden ? "Khôi phục" : "Ẩn"} sản phẩm "${title}" trong marketplace?`,
      confirmText: isHidden ? "Khôi phục" : "Ẩn",
      variant: isHidden ? "default" : "danger",
      fn: () =>
        isHidden ? adminApi.showProduct(id) : adminApi.hideProduct(id),
      ok: isHidden ? "Đã khôi phục" : "Đã ẩn",
      failure: isHidden
        ? "Không thể khôi phục sản phẩm. Vui lòng thử lại."
        : "Không thể ẩn sản phẩm. Vui lòng thử lại.",
    });
  };

  useEffect(() => {
    void load(1);
  }, []);

  return (
    <div>
      <AdminPageHeader
        title="Quản lý sản phẩm"
        description="Xem, tìm kiếm và cập nhật sản phẩm trong gian hàng."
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
                onChange={(e) => setQ(e.target.value)}
                placeholder="Tên sản phẩm hoặc đường dẫn..."
                aria-label="Tìm sản phẩm"
              />
            </AdminFilterField>
            <AdminFilterField label="Trạng thái">
              <select
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as AdminProduct["status"] | "")
                }
                className={adminFilterControlClassName}
                aria-label="Lọc trạng thái sản phẩm"
              >
                <option value="">Tất cả trạng thái</option>
                {(
                  [
                    "draft",
                    "pending",
                    "approved",
                    "rejected",
                    "hidden",
                    "admin_hidden",
                  ] as AdminProduct["status"][]
                ).map((option) => (
                  <option key={option} value={option}>
                    {getProductStatusLabel(option)}
                  </option>
                ))}
              </select>
            </AdminFilterField>
          </AdminListToolbar>
        }
      />

      <div className="neo-card overflow-x-auto bg-white p-4">
        <table className="w-full min-w-[1080px]  text-left">
          <colgroup>
            <col className="w-[280px]" />
            <col className="w-[180px]" />
            <col className="w-[140px]" />
            <col className="w-[120px]" />
            <col className="w-[130px]" />
            <col className="w-[210px]" />
            <col className="w-[300px]" />
          </colgroup>
          <thead>
            <tr className="border-b-2 border-black">
              <th className="p-3">Sản phẩm</th>
              <th className="p-3">Người bán</th>
              <th className="p-3">Giá</th>
              <th className="p-3">Đánh giá</th>
              <th className="p-3">Trạng thái</th>
              <th className="p-3">Phiên bản nguồn</th>
              <th className="p-3">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading && items.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-4">
                  <AdminLoadingState label="ĐANG TẢI SẢN PHẨM..." />
                </td>
              </tr>
            ) : null}
            {items.map((p) => (
              <tr
                key={p.id}
                className="border-b-2 border-black last:border-b-0"
              >
                <td className="min-w-0 p-3">
                  <p
                    className="line-clamp-2 break-words font-black"
                    title={p.title}
                  >
                    {p.title}
                  </p>
                  <p
                    className="truncate text-sm font-semibold text-muted"
                    title={p.category?.name}
                  >
                    {p.category?.name}
                  </p>
                </td>
                <td className="min-w-0 p-3 font-semibold">
                  <Link
                    href={`/admin/sellers/${p.seller.id}`}
                    className="block truncate"
                    title={p.seller?.shopName ?? "-"}
                  >
                    {p.seller?.shopName ?? "-"}
                  </Link>
                </td>
                <td
                  className="p-3 font-black tabular-nums"
                  title={formatCurrency(p.price)}
                >
                  {formatCurrency(p.price)}
                </td>
                <td className="p-3 font-black">
                  {p.averageRating.toFixed(1)} ({p.reviewCount})
                </td>
                <td className="p-3">
                  <StatusBadge value={p.status} domain="product" />
                </td>
                <td className="min-w-0 p-3 align-top">
                  {p.currentVersion?.version ? (
                    <p className="break-words font-black">
                      v{p.currentVersion.version}
                    </p>
                  ) : (
                    <span className="font-bold text-muted">Chưa có</span>
                  )}
                </td>
                <td className="p-3">
                  <div className="flex items-center gap-2">
                    {p.status === "pending" ? (
                      <Button
                        type="button"
                        variant="yellow"
                        className="h-10"
                        disabled={actionId === p.id}
                        onClick={() =>
                          setPendingAction({
                            id: p.id,
                            title: "Duyệt sản phẩm",
                            description: `Xác nhận duyệt sản phẩm "${p.title}"?`,
                            confirmText: "Duyệt",
                            fn: () => adminApi.approveProduct(p.id),
                            ok: "Đã duyệt",
                            failure: "Không thể duyệt sản phẩm. Vui lòng thử lại.",
                          })
                        }
                      >
                        <CheckCircle2
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0"
                        />
                        Duyệt
                      </Button>
                    ) : (
                      <Link
                        href={`/admin/products/${p.id}`}
                        className={buttonClassName("secondary", "h-10")}
                      >
                        <FileArchive
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0"
                        />
                        Tệp sản phẩm
                      </Link>
                    )}
                    {p.status !== "draft" ? (
                      <ActionMenu
                        label={`Thao tác với sản phẩm ${p.title}`}
                        disabled={actionId === p.id}
                        items={[
                          ...(p.status === "pending"
                            ? [
                                {
                                  key: "files",
                                  label: "Tệp sản phẩm",
                                  icon: (
                                    <FileArchive
                                      className="h-4 w-4 shrink-0"
                                      aria-hidden="true"
                                    />
                                  ),
                                  href: `/admin/products/${p.id}`,
                                },
                                {
                                  key: "reject",
                                  label: "Từ chối sản phẩm",
                                  icon: (
                                    <XCircle
                                      className="h-4 w-4 shrink-0"
                                      aria-hidden="true"
                                    />
                                  ),
                                  destructive: true,
                                  onSelect: () =>
                                    setPendingAction({
                                      id: p.id,
                                      title: "Từ chối sản phẩm",
                                      description: `Sản phẩm "${p.title}" sẽ bị từ chối.`,
                                      confirmText: "Từ chối",
                                      variant: "danger",
                                      fn: () =>
                                        adminApi.rejectProduct(
                                          p.id,
                                          "Bị từ chối bởi quản trị viên",
                                        ),
                                      ok: "Đã từ chối",
                                      failure: "Không thể từ chối sản phẩm. Vui lòng thử lại.",
                                    }),
                                },
                              ]
                            : [
                                {
                                  key: "visibility",
                                  label:
                                    p.status === "hidden" ||
                                    p.status === "admin_hidden"
                                      ? "Hiện sản phẩm"
                                      : "Ẩn sản phẩm",
                                  icon:
                                    p.status === "hidden" ||
                                    p.status === "admin_hidden" ? (
                                      <Eye
                                        className="h-4 w-4 shrink-0"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <EyeOff
                                        className="h-4 w-4 shrink-0"
                                        aria-hidden="true"
                                      />
                                    ),
                                  onSelect: () =>
                                    handleToggleProductVisibility(
                                      p.id,
                                      p.title,
                                      p.status,
                                    ),
                                },
                              ]),
                          {
                            key: "delete",
                            label: "Xóa sản phẩm",
                            icon: (
                              <Trash2
                                className="h-4 w-4 shrink-0"
                                aria-hidden="true"
                              />
                            ),
                            destructive: true,
                            separatorBefore: true,
                            onSelect: () =>
                              setPendingAction({
                                id: p.id,
                                title: "Xóa sản phẩm",
                                description: `Xóa sản phẩm "${p.title}"?`,
                                confirmText: "Xóa",
                                variant: "danger",
                                fn: () => adminApi.deleteProduct(p.id),
                                ok: "Đã xóa",
                                failure: "Không thể xóa sản phẩm. Vui lòng thử lại.",
                              }),
                          },
                        ]}
                      />
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
            {!loading && loadError && items.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-4">
                  <AdminErrorState
                    message="Không thể tải danh sách sản phẩm. Vui lòng thử lại."
                    onRetry={() => void load(meta.page)}
                  />
                </td>
              </tr>
            ) : null}
            {!loading && !loadError && items.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="p-6 text-center font-black uppercase text-muted"
                >
                  {VI.EMPTY_STATES.NO_PRODUCTS}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
        {loading && items.length > 0 ? (
          <p
            className="mt-3 text-sm font-black uppercase text-muted"
            role="status"
          >
            Đang cập nhật danh sách sản phẩm...
          </p>
        ) : null}
        {loadError && items.length > 0 ? (
          <AdminErrorState
            message="Không thể cập nhật danh sách sản phẩm. Vui lòng thử lại."
            onRetry={() => void load(meta.page)}
          />
        ) : null}
        <AdminPagination {...meta} disabled={loading} onPageChange={load} />
      </div>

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
