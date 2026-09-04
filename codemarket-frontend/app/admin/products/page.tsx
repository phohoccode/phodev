"use client";

import { useEffect, useState } from "react";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { formatCurrency, formatFileSize } from "@/lib/utils";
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
};

export default function AdminProductsPage() {
  const [items, setItems] = useState<AdminProduct[]>([]);
  const [q, setQ] = useState("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(
    null,
  );

  async function load(nextPage = meta.page) {
    try {
      setLoading(true);
      const result = await adminApi.products({ q, page: nextPage });
      setItems(result.items);
      setMeta(pageMeta(result));
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error ? error.message : "Không thể tải sản phẩm",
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
    });
  };

  useEffect(() => {
    void load(1);
  }, []);

  return (
    <div>
      <AdminPageHeader
        title="Quản lý sản phẩm"
        description="Danh sách sản phẩm, trạng thái và thông tin liên quan."
        toolbar={
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm sản phẩm..."
            />
            <Button type="button" variant="pink" onClick={() => load(1)}>
              Tìm kiếm
            </Button>
          </div>
        }
      />

      <div className="neo-card overflow-x-auto bg-white p-4">
        <table className="w-full min-w-[1080px] table-fixed text-left">
          <colgroup>
            <col className="w-[280px]" />
            <col className="w-[180px]" />
            <col className="w-[140px]" />
            <col className="w-[120px]" />
            <col className="w-[130px]" />
            <col className="w-[210px]" />
            <col className="w-[240px]" />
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
            {loading ? (
              <tr>
                <td colSpan={7} className="p-4">
                  <AdminLoadingState label="ĐANG TẢI SẢN PHẨM..." />
                </td>
              </tr>
            ) : null}
            {!loading &&
              items.map((p) => (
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
                    <span
                      className="block truncate"
                      title={p.seller?.shopName ?? "-"}
                    >
                      {p.seller?.shopName ?? "-"}
                    </span>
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
                    <StatusBadge value={p.status} />
                  </td>
                  <td className="min-w-0 p-3 align-top">
                    {p.currentVersion?.version ? (
                      <details>
                        <summary className="cursor-pointer break-words font-black">
                          v{p.currentVersion.version} ({p.versions?.length ?? 0})
                        </summary>
                        <div className="mt-2 grid max-h-56 gap-2 overflow-y-auto pr-1 text-xs">
                          {(p.versions ?? []).map((version) => (
                            <div
                              key={version.id}
                              className="border-2 border-black bg-paper p-2"
                            >
                              <p className="break-words font-black">
                                v{version.version ?? "Legacy"}
                              </p>
                              <p
                                className="break-all font-semibold text-muted"
                                title={version.originalName}
                              >
                                {version.originalName} · {formatFileSize(version.size)}
                              </p>
                              {version.changelog ? (
                                <p className="mt-1 whitespace-pre-wrap break-words font-semibold text-muted">
                                  {version.changelog}
                                </p>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      </details>
                    ) : (
                      <span className="font-bold text-muted">Chưa có</span>
                    )}
                  </td>
                  <td className="p-3">
                    <div className="flex gap-2 flex-wrap">
                      {p.status === "pending" && (
                        <>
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
                              })
                            }
                          >
                            Duyệt
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            className="h-10"
                            disabled={actionId === p.id}
                            onClick={() =>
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
                              })
                            }
                          >
                            Từ chối
                          </Button>
                        </>
                      )}

                      {p.status !== "draft" ? (
                        <>
                          <Button
                            type="button"
                            variant={
                              p.status === "hidden" ||
                              p.status === "admin_hidden"
                                ? "primary"
                                : "secondary"
                            }
                            className="h-10"
                            disabled={actionId === p.id}
                            onClick={() =>
                              handleToggleProductVisibility(
                                p.id,
                                p.title,
                                p.status,
                              )
                            }
                          >
                            {p.status === "hidden" ||
                            p.status === "admin_hidden"
                              ? "Khôi phục"
                              : "Ẩn"}
                          </Button>
                          <Button
                            type="button"
                            variant="pink"
                            className="h-10"
                            disabled={actionId === p.id}
                            onClick={() =>
                              setPendingAction({
                                id: p.id,
                                title: "Xóa sản phẩm",
                                description: `Xóa sản phẩm "${p.title}"?`,
                                confirmText: "Xóa",
                                variant: "danger",
                                fn: () => adminApi.deleteProduct(p.id),
                                ok: "Đã xóa",
                              })
                            }
                          >
                            Xóa
                          </Button>
                        </>
                      ) : (
                        <span className="text-sm text-muted-foreground">
                          Chưa gửi duyệt
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            {!loading && items.length === 0 ? (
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
        <AdminPagination {...meta} onPageChange={load} />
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
