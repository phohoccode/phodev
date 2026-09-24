"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  ArrowRight,
  Ban,
  CheckCircle2,
  Eye,
  RotateCcw,
  WalletCards,
  XCircle,
} from "lucide-react";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import {
  AdminFilterField,
  AdminListToolbar,
  adminFilterControlClassName,
} from "@/components/admin/admin-list-toolbar";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { getUserFacingErrorMessage } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import type { AdminSeller } from "@/types/admin";
import type {
  SellerStatus,
  SellerWallet,
  SellerWalletAdjustment,
  SellerWalletAdjustmentDirection,
  SellerWalletAdjustmentReason,
} from "@/types/seller";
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

function moderationIcon(action: SellerModerationAction) {
  if (action === "approve") {
    return <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />;
  }
  if (action === "reject") {
    return <XCircle aria-hidden="true" className="h-4 w-4 shrink-0" />;
  }
  if (action === "suspend") {
    return <Ban aria-hidden="true" className="h-4 w-4 shrink-0" />;
  }
  if (action === "restore") {
    return <Eye aria-hidden="true" className="h-4 w-4 shrink-0" />;
  }
  return <RotateCcw aria-hidden="true" className="h-4 w-4 shrink-0" />;
}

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
    successMessage: "Đã duyệt người bán.",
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
      `Gian hàng “${shopName}” sẽ được đưa về trạng thái chờ xét duyệt để quản trị viên xem xét lại.`,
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
  const [filterStatus, setFilterStatus] = useState<SellerStatus | "">("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [pendingAction, setPendingAction] = useState<PendingSellerAction>(null);
  const [mutationLoading, setMutationLoading] = useState(false);
  const mutationInFlightRef = useRef(false);
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [adjustSeller, setAdjustSeller] = useState<AdminSeller | null>(null);
  const [adjustWallet, setAdjustWallet] = useState<SellerWallet | null>(null);
  const [adjustments, setAdjustments] = useState<SellerWalletAdjustment[]>([]);
  const [adjustmentPage, setAdjustmentPage] = useState(1);
  const [adjustmentTotalPages, setAdjustmentTotalPages] = useState(1);
  const [adjustLoading, setAdjustLoading] = useState(false);
  const [adjustSubmitting, setAdjustSubmitting] = useState(false);
  const [adjustDirection, setAdjustDirection] =
    useState<SellerWalletAdjustmentDirection>("CREDIT");
  const [adjustAmount, setAdjustAmount] = useState("");
  const [adjustReason, setAdjustReason] =
    useState<SellerWalletAdjustmentReason>("MANUAL_RECONCILIATION");
  const [adjustNote, setAdjustNote] = useState("");
  const [pendingAdjustment, setPendingAdjustment] = useState(false);

  async function openAdjustment(seller: AdminSeller, page = 1) {
    setAdjustSeller(seller);
    setAdjustLoading(true);
    try {
      const [wallet, history] = await Promise.all([
        adminApi.sellerWallet(seller.id),
        adminApi.walletAdjustments(seller.id, { page, limit: 20 }),
      ]);
      setAdjustWallet(wallet);
      setAdjustments(history.items);
      setAdjustmentPage(history.page);
      setAdjustmentTotalPages(history.totalPages);
    } catch (error) {
      setAdjustSeller(null);
      setMessage(
        getUserFacingErrorMessage(error, "Không thể tải ví người bán."),
      );
      setToastType("error");
    } finally {
      setAdjustLoading(false);
    }
  }

  async function submitAdjustment() {
    if (!adjustSeller || adjustSubmitting) return;
    setAdjustSubmitting(true);
    try {
      await adminApi.createWalletAdjustment(adjustSeller.id, {
        direction: adjustDirection,
        amount: adjustAmount,
        reason: adjustReason,
        note: adjustNote,
        idempotencyKey: crypto.randomUUID(),
      });
      setPendingAdjustment(false);
      setAdjustAmount("");
      setAdjustNote("");
      setMessage("Đã điều chỉnh số dư ví.");
      setToastType("success");
      await openAdjustment(adjustSeller);
    } catch (error) {
      setMessage(
        getUserFacingErrorMessage(error, "Không thể điều chỉnh số dư ví."),
      );
      setToastType("error");
    } finally {
      setAdjustSubmitting(false);
    }
  }

  const load = useCallback(
    async (page = 1, nextQ = q, nextStatus = status) => {
      setLoading(true);
      setLoadError("");
      try {
        const result = await adminApi.sellers({
          q: nextQ,
          status: nextStatus,
          page,
        });
        setItems(result.items);
        setMeta(pageMeta(result));
      } catch (error) {
        setLoadError(
          getUserFacingErrorMessage(error, "Không thể tải danh sách người bán."),
        );
        setToastType("error");
        setMessage(
          getUserFacingErrorMessage(error, "Không thể tải danh sách người bán."),
        );
      } finally {
        setLoading(false);
      }
    },
    [q, status],
  );

  useEffect(() => {
    void load(1, "", "");
    // Initial request only; draft filter edits stay local until submit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextQuery = search.trim();
    setQ(nextQuery);
    setStatus(filterStatus);
    void load(1, nextQuery, filterStatus);
  }

  function resetFilters() {
    setSearch("");
    setQ("");
    setStatus("");
    setFilterStatus("");
    void load(1, "", "");
  }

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
      setMessage(
        getUserFacingErrorMessage(
          error,
          `Không thể ${content.confirmText.toLocaleLowerCase("vi-VN")}. Vui lòng thử lại.`,
        ),
      );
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
        title="Quản lý người bán"
        description={
          "Trang quản lý danh sách người bán, trạng thái và các thao tác liên quan."
        }
        toolbar={
          <AdminListToolbar
            onSubmit={submitFilters}
            onReset={resetFilters}
            canReset={Boolean(search.trim() || filterStatus)}
            loading={loading}
          >
            <AdminFilterField
              label="Tìm kiếm"
              className="min-w-0 flex-1 basis-full"
            >
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Tên cửa hàng, đường dẫn hoặc email..."
                aria-label="Tìm người bán"
              />
            </AdminFilterField>
            <AdminFilterField label="Trạng thái">
              <select
                value={filterStatus}
                onChange={(event) =>
                  setFilterStatus(event.target.value as SellerStatus | "")
                }
                className={adminFilterControlClassName}
                aria-label="Lọc trạng thái người bán"
              >
                {statusOptions.map((option) => (
                  <option key={option.value || "all"} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </AdminFilterField>
          </AdminListToolbar>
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
            {loading && items.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-4">
                  <AdminLoadingState label="ĐANG TẢI NGƯỜI BÁN..." />
                </td>
              </tr>
            ) : null}
            {!loading && loadError && items.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-4">
                  <AdminErrorState
                    message="Không thể tải danh sách người bán. Vui lòng thử lại."
                    onRetry={() => void load(meta.page)}
                  />
                </td>
              </tr>
            ) : null}
            {!loading && !loadError && items.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="p-6 text-center font-black uppercase"
                >
                  Không có hồ sơ phù hợp.
                </td>
              </tr>
            ) : null}
            {items.map((seller) => (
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
                  <StatusBadge value={seller.status} domain="seller" />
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
                  <div className="flex items-center gap-2">
                    {transitions[seller.status][0] ? (
                      <Button
                        type="button"
                        variant={transitions[seller.status][0].variant}
                        className="h-10"
                        disabled={mutationLoading}
                        onClick={() => {
                          const transition = transitions[seller.status][0];
                          if (!transition || mutationLoading) return;
                          setPendingAction({
                            sellerId: seller.id,
                            shopName: seller.shopName,
                            action: transition.action,
                            nextStatus: transition.status,
                          });
                        }}
                      >
                        {moderationIcon(transitions[seller.status][0].action)}
                        {transitions[seller.status][0].label}
                      </Button>
                    ) : null}
                    <ActionMenu
                      label={`Thao tác với gian hàng ${seller.shopName}`}
                      disabled={mutationLoading}
                      items={[
                        ...transitions[seller.status]
                          .slice(1)
                          .map((transition) => ({
                            key: transition.action,
                            label: transition.label,
                            icon: moderationIcon(transition.action),
                            destructive:
                              transition.action === "reject" ||
                              transition.action === "suspend",
                            onSelect: () =>
                              setPendingAction({
                                sellerId: seller.id,
                                shopName: seller.shopName,
                                action: transition.action,
                                nextStatus: transition.status,
                              }),
                          })),
                        {
                          key: "wallet-adjustment",
                          label: "Điều chỉnh số dư",
                          icon: (
                            <WalletCards
                              aria-hidden="true"
                              className="h-4 w-4 shrink-0"
                            />
                          ),
                          separatorBefore:
                            transitions[seller.status].length > 1,
                          onSelect: () => void openAdjustment(seller),
                        },
                      ]}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {loading && items.length > 0 ? (
          <p
            className="mt-3 text-sm font-black uppercase text-muted"
            role="status"
          >
            Đang cập nhật danh sách người bán...
          </p>
        ) : null}
        {loadError && items.length > 0 ? (
          <AdminErrorState
            message="Không thể cập nhật danh sách người bán. Vui lòng thử lại."
            onRetry={() => void load(meta.page)}
          />
        ) : null}
        <AdminPagination
          {...meta}
          disabled={loading}
          onPageChange={(page) => void load(page)}
        />
      </div>
      <Dialog
        open={adjustSeller !== null}
        title="Điều chỉnh số dư ví"
        size="3xl"
        bodyClassName="py-0"
        zIndex={40}
        closeOnBackdrop={!adjustSubmitting && !pendingAdjustment}
        closeOnEscape={!adjustSubmitting && !pendingAdjustment}
        lockBodyScroll
        onClose={() => {
          if (!adjustSubmitting) setAdjustSeller(null);
        }}
      >
        {adjustSeller ? (
          <div>
            {adjustLoading ? (
              <p className="p-6 font-black uppercase">Đang tải ví...</p>
            ) : (
              <>
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <div className="border-2 border-black bg-green-100 p-3">
                    <p className="text-xs font-black uppercase">Khả dụng</p>
                    <p className="mt-1 text-lg font-black">
                      {formatCurrency(adjustWallet?.availableBalance ?? 0)}
                    </p>
                  </div>
                  <div className="border-2 border-black bg-blue-100 p-3">
                    <p className="text-xs font-black uppercase">Đang chờ</p>
                    <p className="mt-1 text-lg font-black">
                      {formatCurrency(adjustWallet?.pendingBalance ?? 0)}
                    </p>
                  </div>
                  <div className="border-2 border-black bg-pink-100 p-3">
                    <p className="text-xs font-black uppercase">Bị giữ</p>
                    <p className="mt-1 text-lg font-black">
                      {formatCurrency(adjustWallet?.heldBalance ?? 0)}
                    </p>
                  </div>
                </div>
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <label className="font-black uppercase">
                    Hướng điều chỉnh
                    <select
                      value={adjustDirection}
                      onChange={(e) =>
                        setAdjustDirection(
                          e.target.value as SellerWalletAdjustmentDirection,
                        )
                      }
                      className="mt-1 h-11 w-full border-2 border-black bg-white px-2"
                    >
                      <option value="CREDIT">Cộng tiền</option>
                      <option value="DEBIT">Trừ tiền</option>
                    </select>
                  </label>
                  <label className="font-black uppercase">
                    Số tiền
                    <input
                      value={adjustAmount}
                      onChange={(e) => setAdjustAmount(e.target.value)}
                      inputMode="decimal"
                      placeholder="0.00"
                      className="mt-1 h-11 w-full border-2 border-black px-2"
                    />
                  </label>
                  <label className="font-black uppercase">
                    Lý do
                    <select
                      value={adjustReason}
                      onChange={(e) =>
                        setAdjustReason(
                          e.target.value as SellerWalletAdjustmentReason,
                        )
                      }
                      className="mt-1 h-11 w-full border-2 border-black bg-white px-2"
                    >
                      <option value="MANUAL_RECONCILIATION">
                        Điều chỉnh số dư thủ công
                      </option>
                      <option value="REFUND_RECONCILIATION">
                        Điều chỉnh do hoàn tiền
                      </option>
                      <option value="PAYOUT_RECONCILIATION">
                        Điều chỉnh do yêu cầu rút tiền
                      </option>
                      <option value="TRANSACTION_CORRECTION">
                        Điều chỉnh giao dịch
                      </option>
                      <option value="OTHER">Khác</option>
                    </select>
                  </label>
                  <label className="font-black uppercase sm:col-span-3">
                    Ghi chú
                    <textarea
                      value={adjustNote}
                      onChange={(e) => setAdjustNote(e.target.value)}
                      rows={3}
                      className="mt-1 w-full neo-input min-h-24"
                      placeholder="Nêu rõ lý do điều chỉnh"
                    />
                  </label>
                </div>
                <div className="mt-4 flex justify-end">
                  <Button
                    type="button"
                    variant="yellow"
                    className="md:w-auto w-full"
                    disabled={
                      adjustSubmitting || !adjustAmount || !adjustNote.trim()
                    }
                    onClick={() => setPendingAdjustment(true)}
                  >
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                    Tiếp tục xác nhận
                  </Button>
                </div>
                <div className="mt-6 border-t-2 border-black pt-4">
                  <h3 className="font-black uppercase">Lịch sử điều chỉnh</h3>
                  <div className="mt-2 space-y-2">
                    {adjustments.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap justify-between gap-2 border-b border-black py-2 text-sm"
                      >
                        <span className="font-bold">
                          {item.direction === "CREDIT" ? "Cộng" : "Trừ"} ·{" "}
                          {formatCurrency(item.amount)}
                        </span>
                        <span className="font-semibold text-muted">
                          {new Date(item.createdAt).toLocaleString("vi-VN")}
                        </span>
                      </div>
                    ))}
                    {!adjustments.length ? (
                      <p className="text-sm font-semibold text-muted">
                        Chưa có điều chỉnh.
                      </p>
                    ) : null}
                    <Pagination
                      page={adjustmentPage}
                      totalPages={adjustmentTotalPages}
                      disabled={adjustLoading}
                      onPageChange={(nextPage) =>
                        adjustSeller &&
                        void openAdjustment(adjustSeller, nextPage)
                      }
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        ) : null}
      </Dialog>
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
      <ConfirmDialog
        open={pendingAdjustment}
        title="Xác nhận điều chỉnh số dư?"
        description="Thao tác này sẽ ghi nhận một giao dịch cố định vào lịch sử ví và cập nhật số dư khả dụng. Sau khi thực hiện, hệ thống không thể tự động hoàn tác."
        confirmText="Điều chỉnh số dư"
        loading={adjustSubmitting}
        onConfirm={submitAdjustment}
        onClose={() => {
          if (!adjustSubmitting) setPendingAdjustment(false);
        }}
      />
      <Toast message={message} type={toastType} />
    </div>
  );
}
