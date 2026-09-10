"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { ErrorState } from "@/components/common/error-state";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button, buttonClassName } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { Toast } from "@/components/ui/toast";
import { VI } from "@/lib/i18n/vi";
import { sellerApi } from "@/lib/seller";
import { formatCurrency } from "@/lib/utils";
import type { SellerProduct } from "@/types/seller";
import { StatusBadge } from "@/components/admin/status-badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

type PendingAction = {
  id: string;
  title: string;
  description: string;
  confirmText: string;
  variant?: "default" | "danger";
  fn: () => Promise<unknown>;
  ok: string;
};

export default function SellerProductsPage() {
  const [products, setProducts] = useState<SellerProduct[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [actionId, setActionId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(
    null,
  );

  async function loadProducts(nextPage = page) {
    try {
      setLoading(true);
      setLoadError("");
      const result = await sellerApi.getProductsPage({
        page: nextPage,
        limit: 20,
      });
      setProducts(result.items);
      setPage(result.page);
      setTotalPages(result.totalPages);
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : VI.MESSAGES.SOMETHING_WENT_WRONG,
      );
      setToastType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : VI.MESSAGES.SOMETHING_WENT_WRONG,
      );
    } finally {
      setLoading(false);
    }
  }

  async function runAction(
    id: string,
    action: () => Promise<unknown>,
    success: string,
  ) {
    try {
      setActionId(id);
      await action();
      setToastType("success");
      setMessage(success);
      await loadProducts(page);
      if (pendingAction) setPendingAction(null);
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error ? error.message : VI.MESSAGES.OPERATION_FAILED,
      );
    } finally {
      setActionId(null);
      window.setTimeout(() => setMessage(""), 2400);
    }
  }

  useEffect(() => {
    void loadProducts(1);
  }, []);

  return (
    <div>
      <div className="neo-panel mb-6 flex flex-col justify-between gap-4 bg-paper p-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-black uppercase text-black">
            {VI.SELLER.SELLER_DASHBOARD}
          </p>
          <h1 className="mt-2 neo-page-title">{VI.NAV.PRODUCTS}</h1>
        </div>
        <Link
          href="/seller/products/create"
          className={buttonClassName("pink")}
        >
          <Plus aria-hidden="true" className="h-4 w-4 shrink-0" />
          Thêm sản phẩm
        </Link>
      </div>

      <div className="neo-card overflow-x-auto bg-white p-4">
        <table className="w-full min-w-[820px] table-fixed border-collapse text-left">
          <colgroup>
            <col className="w-[280px]" />
            <col className="w-[130px]" />
            <col className="w-[140px]" />
            <col className="w-[90px]" />
            <col className="w-[120px]" />
            <col className="w-[220px]" />
          </colgroup>
          <thead>
            <tr className="border-b-2 border-black">
              <th className="p-3 text-xs font-black uppercase">Sản phẩm</th>
              <th className="p-3 text-xs font-black uppercase">
                {VI.ORDERS.ORDER_STATUS}
              </th>
              <th className="p-3 text-xs font-black uppercase">
                {VI.PRODUCTS.PRICE}
              </th>
              <th className="p-3 text-xs font-black uppercase">Bán hàng</th>
              <th className="p-3 text-xs font-black uppercase">
                {VI.PRODUCTS.RATING}
              </th>
              <th className="p-3 text-xs font-black uppercase">
                {VI.ADMIN.ACTION}
              </th>
            </tr>
          </thead>
          <tbody>
            {loading && products.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="p-6 text-center font-black uppercase text-muted"
                >
                  {VI.COMMON.LOADING}
                </td>
              </tr>
            ) : null}
            {products.map((product) => (
              <tr
                key={product.id}
                className="border-b-2 border-black last:border-b-0"
              >
                <td className="min-w-0 p-3">
                  <Link
                    href={`/seller/products/${product.id}/edit`}
                    className="line-clamp-2 hover:underline break-words font-black uppercase text-black"
                    title={`Chỉnh sửa sản phẩm ${product.title}`}
                  >
                    {product.title}
                  </Link>
                  <p
                    className="truncate text-sm font-semibold text-muted"
                    title={product.category?.name}
                  >
                    {product.category?.name}
                  </p>
                  {product.status === "admin_hidden" ? (
                    <p className="mt-1 text-xs font-black text-punch">
                      Quản trị viên đã ẩn sản phẩm. Bạn có thể chỉnh sửa nhưng
                      không thể tự gửi duyệt hoặc hiển thị lại.
                    </p>
                  ) : null}
                </td>
                <td className="p-3">
                  <StatusBadge value={product.status} domain="product" />
                </td>
                <td
                  className="p-3 font-black tabular-nums"
                  title={formatCurrency(product.price)}
                >
                  {formatCurrency(product.price)}
                </td>
                <td className="p-3 font-black">{product.salesCount}</td>
                <td className="p-3 font-black">
                  {product.averageRating.toFixed(1)} ({product.reviewCount})
                </td>
                <td className="p-3">
                  <div className="flex items-center gap-2">
                    {(product.status === "draft" ||
                      product.status === "rejected") && (
                      <Button
                        type="button"
                        title="Gửi sản phẩm cho quản trị viên phê duyệt"
                        aria-label={`Gửi sản phẩm ${product.title} cho quản trị viên phê duyệt`}
                        variant="secondary"
                        className="h-10"
                        disabled={actionId === product.id}
                        onClick={() =>
                          runAction(
                            product.id,
                            () => sellerApi.submitProduct(product.id),
                            "Đã gửi sản phẩm để duyệt.",
                          )
                        }
                      >
                        <Send aria-hidden="true" className="h-4 w-4 shrink-0" />
                        <span className="hidden sm:inline">Gửi duyệt</span>
                      </Button>
                    )}
                    <ActionMenu
                      label={`Thao tác với sản phẩm ${product.title}`}
                      disabled={actionId === product.id}
                      items={[
                        {
                          key: "edit",
                          label: "Chỉnh sửa sản phẩm",
                          href: `/seller/products/${product.id}/edit`,
                          icon: (
                            <Pencil
                              aria-hidden="true"
                              className="h-4 w-4 shrink-0"
                            />
                          ),
                        },
                        ...(product.status === "pending" ||
                        product.status === "approved" ||
                        product.status === "hidden"
                          ? [
                              {
                                key: "visibility",
                                label:
                                  product.status === "hidden"
                                    ? "Hiển thị sản phẩm"
                                    : "Ẩn sản phẩm",
                                icon:
                                  product.status === "hidden" ? (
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
                                  void runAction(
                                    product.id,
                                    () =>
                                      product.status === "hidden"
                                        ? sellerApi.showProduct(product.id)
                                        : sellerApi.hideProduct(product.id),
                                    product.status === "hidden"
                                      ? "Đã hiển thị sản phẩm."
                                      : "Đã ẩn sản phẩm.",
                                  ),
                              },
                            ]
                          : []),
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
                              id: product.id,
                              title: "Xóa sản phẩm này?",
                              description: `Bạn có chắc chắn muốn xóa sản phẩm "${product.title}"? Hành động này không thể hoàn tác.`,
                              confirmText: "Xóa",
                              variant: "danger",
                              fn: () => sellerApi.deleteProduct(product.id),
                              ok: "Đã xóa sản phẩm.",
                            }),
                        },
                      ]}
                    />
                  </div>
                </td>
              </tr>
            ))}
            {!loading && loadError ? (
              <tr>
                <td colSpan={6} className="p-4">
                  <ErrorState message="Không thể tải sản phẩm. Vui lòng thử lại." />
                </td>
              </tr>
            ) : null}
            {!loading && !loadError && products.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="p-6 text-center font-black uppercase text-muted"
                >
                  {VI.EMPTY_STATES.NO_PRODUCTS}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <Pagination
        page={page}
        totalPages={totalPages}
        disabled={loading}
        onPageChange={(nextPage) => void loadProducts(nextPage)}
      />
      {loading && products.length > 0 ? (
        <p
          className="mt-3 text-sm font-black uppercase text-muted"
          role="status"
        >
          Đang cập nhật danh sách sản phẩm...
        </p>
      ) : null}
      <Toast message={message} type={toastType} />

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.title ?? ""}
        description={pendingAction?.description ?? ""}
        confirmText={pendingAction?.confirmText}
        cancelText="Hủy"
        variant={pendingAction?.variant}
        loading={Boolean(actionId)}
        onConfirm={() => {
          if (!pendingAction) return;
          runAction(pendingAction.id, pendingAction.fn, pendingAction.ok);
        }}
        onClose={() => setPendingAction(null)}
      />
    </div>
  );
}
