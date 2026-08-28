"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { getSellerStatusLabel } from "@/lib/seller-status";
import type { AdminSeller } from "@/types/admin";
import type { SellerStatus } from "@/types/seller";
import Link from "next/link";

const statusOptions: Array<{ value: SellerStatus | ""; label: string }> = [
  { value: "", label: "Tất cả trạng thái" },
  { value: "pending", label: "Chờ xét duyệt" },
  { value: "approved", label: "Đã duyệt" },
  { value: "rejected", label: "Chưa được chấp thuận" },
  { value: "suspended", label: "Tạm ngưng" },
];

const transitions: Record<
  SellerStatus,
  Array<{
    action: SellerModerationAction;
    status: SellerStatus;
    label: string;
    variant: "yellow" | "pink" | "secondary";
  }>
> = {
  pending: [
    {
      action: "approve",
      status: "approved",
      label: "Duyệt",
      variant: "yellow",
    },
    {
      action: "reject",
      status: "rejected",
      label: "Từ chối",
      variant: "pink",
    },
  ],
  approved: [
    {
      action: "suspend",
      status: "suspended",
      label: "Tạm ngưng",
      variant: "pink",
    },
  ],
  rejected: [
    {
      action: "reopen",
      status: "pending",
      label: "Mở xét duyệt lại",
      variant: "secondary",
    },
    {
      action: "approve",
      status: "approved",
      label: "Duyệt",
      variant: "yellow",
    },
  ],
  suspended: [
    {
      action: "restore",
      status: "approved",
      label: "Khôi phục",
      variant: "yellow",
    },
  ],
};

type SellerModerationAction =
  "approve" | "reject" | "suspend" | "restore" | "reopen";

type PendingSellerAction = {
  sellerId: string;
  shopName: string;
  action: SellerModerationAction;
  nextStatus: SellerStatus;
} | null;

const actionDialogContent: Record<
  SellerModerationAction,
  {
    title: string;
    description: (shopName: string) => string;
    confirmText: string;
    successMessage: string;
    variant: "default" | "danger";
  }
> = {
  approve: {
    title: "Duyệt người bán?",
    description: (shopName) =>
      `Gian hàng “${shopName}” sẽ được phép sử dụng đầy đủ các chức năng bán hàng.`,
    confirmText: "Duyệt người bán",
    successMessage: "Đã duyệt người bán thành công.",
    variant: "default",
  },
  reject: {
    title: "Từ chối người bán?",
    description: (shopName) =>
      `Gian hàng “${shopName}” sẽ không được phép sử dụng các chức năng bán hàng.`,
    confirmText: "Từ chối",
    successMessage: "Đã từ chối người bán.",
    variant: "danger",
  },
  suspend: {
    title: "Tạm ngưng người bán?",
    description: (shopName) =>
      `Gian hàng “${shopName}” sẽ tạm thời bị khóa các chức năng bán hàng cho đến khi được khôi phục.`,
    confirmText: "Tạm ngưng",
    successMessage: "Đã tạm ngưng người bán.",
    variant: "danger",
  },
  restore: {
    title: "Khôi phục người bán?",
    description: (shopName) =>
      `Gian hàng “${shopName}” sẽ được phép tiếp tục sử dụng các chức năng bán hàng.`,
    confirmText: "Khôi phục",
    successMessage: "Đã khôi phục người bán.",
    variant: "default",
  },
  reopen: {
    title: "Mở lại xét duyệt?",
    description: (shopName) =>
      `Gian hàng “${shopName}” sẽ được đưa về trạng thái chờ xét duyệt để Admin xem xét lại.`,
    confirmText: "Mở xét duyệt lại",
    successMessage: "Đã mở xét duyệt lại cho người bán.",
    variant: "default",
  },
};

export default function AdminSellersPage() {
  const [items, setItems] = useState<AdminSeller[]>([]);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<SellerStatus | "">("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [pendingAction, setPendingAction] = useState<PendingSellerAction>(null);
  const [mutationLoading, setMutationLoading] = useState(false);
  const mutationInFlightRef = useRef(false);
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  const load = useCallback(
    async (page = 1) => {
      setLoading(true);
      try {
        const result = await adminApi.sellers({ q, status, page });
        setItems(result.items);
        setMeta(pageMeta(result));
      } catch (error) {
        setToastType("error");
        setMessage(
          error instanceof Error
            ? error.message
            : "Không thể tải danh sách người bán.",
        );
      } finally {
        setLoading(false);
      }
    },
    [q, status],
  );

  useEffect(() => {
    void load(1);
  }, [load]);

  async function confirmPendingAction() {
    if (!pendingAction || mutationInFlightRef.current) return;

    const action = pendingAction;
    const content = actionDialogContent[action.action];
    mutationInFlightRef.current = true;
    setMutationLoading(true);
    try {
      await adminApi.updateSellerStatus(action.sellerId, action.nextStatus);
      setPendingAction(null);
      await load(meta.page);
      setToastType("success");
      setMessage(content.successMessage);
    } catch (error) {
      setToastType("error");
      setMessage(error instanceof Error ? error.message : "Thao tác thất bại.");
    } finally {
      mutationInFlightRef.current = false;
      setMutationLoading(false);
    }
  }

  const pendingDialogContent = pendingAction
    ? actionDialogContent[pendingAction.action]
    : null;

  return (
    <div>
      <AdminPageHeader
        title="Duyệt người bán"
        description={
          "Xét duyệt, tạm ngưng và khôi phục quyền kinh doanh của gian hàng."
        }
        toolbar={
          <form
            className="grid gap-3 md:grid-cols-[1fr_240px_auto]"
            onSubmit={(event) => {
              event.preventDefault();
              const nextQuery = search.trim();
              if (nextQuery === q) void load(1);
              else setQ(nextQuery);
            }}
          >
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm tên shop, slug, email..."
            />
            <select
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as SellerStatus | "")
              }
              className="h-12 border-2 border-black bg-white px-3 text-sm font-black uppercase shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
              aria-label="Lọc trạng thái người bán"
            >
              {statusOptions.map((option) => (
                <option key={option.value || "all"} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <Button type="submit" variant="pink">
              Tìm kiếm
            </Button>
          </form>
        }
      />

      <div className="neo-card overflow-x-auto bg-white p-4">
        <table className="w-full min-w-[980px] text-left">
          <thead>
            <tr className="border-b-2 border-black">
              <th className="p-3">Gian hàng</th>
              <th className="p-3">Tài khoản</th>
              <th className="p-3">Trạng thái</th>
              <th className="p-3">Ngày đăng ký</th>
              <th className="p-3">Hoạt động</th>
              <th className="p-3">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="p-4">
                  <AdminLoadingState label="ĐANG TẢI NGƯỜI BÁN..." />
                </td>
              </tr>
            ) : null}
            {!loading && items.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="p-6 text-center font-black uppercase"
                >
                  Không có hồ sơ phù hợp.
                </td>
              </tr>
            ) : null}
            {!loading
              ? items.map((seller) => (
                  <tr
                    key={seller.id}
                    className="border-b-2 border-black last:border-0"
                  >
                    <td className="p-3">
                      <Link
                        href={`/sellers/${seller.slug}`}
                        className="block hover:underline"
                      >
                        <p className="font-black">{seller.shopName}</p>
                        <p className="text-sm font-semibold text-muted">
                          /{seller.slug}
                        </p>
                      </Link>
                    </td>
                    <td className="p-3">
                      <p className="break-all font-bold">{seller.user.email}</p>
                      <p className="text-sm font-semibold text-muted">
                        {seller.user.fullName ?? seller.user.username ?? "-"}
                      </p>
                    </td>
                    <td className="p-3">
                      <StatusBadge
                        value={seller.status}
                        label={getSellerStatusLabel(seller.status)}
                      />
                    </td>
                    <td className="p-3 text-sm font-bold">
                      {new Intl.DateTimeFormat("vi-VN", {
                        dateStyle: "medium",
                      }).format(new Date(seller.createdAt))}
                    </td>
                    <td className="p-3 text-sm font-bold">
                      <p>{seller._count.products} sản phẩm</p>
                      <p>{seller._count.orderItems} lượt bán</p>
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-2">
                        {transitions[seller.status].map((transition) => (
                          <Button
                            key={transition.status}
                            type="button"
                            variant={transition.variant}
                            className="h-10"
                            disabled={mutationLoading}
                            onClick={() => {
                              if (mutationLoading) return;
                              setPendingAction({
                                sellerId: seller.id,
                                shopName: seller.shopName,
                                action: transition.action,
                                nextStatus: transition.status,
                              });
                            }}
                          >
                            {transition.label}
                          </Button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))
              : null}
          </tbody>
        </table>
        <AdminPagination {...meta} onPageChange={(page) => void load(page)} />
      </div>
      <ConfirmDialog
        open={pendingAction !== null}
        title={pendingDialogContent?.title ?? "Xác nhận thao tác"}
        description={
          pendingAction && pendingDialogContent
            ? pendingDialogContent.description(pendingAction.shopName)
            : ""
        }
        confirmText={pendingDialogContent?.confirmText}
        cancelText="Hủy"
        variant={pendingDialogContent?.variant}
        loading={mutationLoading}
        onConfirm={confirmPendingAction}
        onClose={() => {
          if (!mutationLoading) setPendingAction(null);
        }}
      />
      <Toast message={message} type={toastType} />
    </div>
  );
}
