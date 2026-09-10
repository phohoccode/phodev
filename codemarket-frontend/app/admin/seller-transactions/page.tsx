"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, CirclePause } from "lucide-react";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { ActionMenu } from "@/components/ui/action-menu";
import { Pagination } from "@/components/ui/pagination";
import { ConfirmationSummary } from "@/components/ui/confirmation-summary";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { getStatusLabel } from "@/lib/status-presentation";
import { formatCurrency } from "@/lib/utils";
import type { SellerTransaction } from "@/types/seller";

export default function AdminSellerTransactionsPage() {
  const [pendingAction, setPendingAction] = useState<{
    type: "release" | "hold";
    transaction: SellerTransaction;
  } | null>(null);
  const [items, setItems] = useState<SellerTransaction[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  async function load() {
    setLoading(true);
    try {
      const result = await adminApi.pendingSellerTransactions({
        page,
        limit: 20,
      });
      setItems(result.items);
      setPage(result.page);
      setTotalPages(result.totalPages);
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Không thể tải giao dịch chờ duyệt.",
        "error",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [page]);

  function showToast(text: string, type: "success" | "error") {
    setToastType(type);
    setMessage(text);
    window.setTimeout(() => setMessage(""), 2600);
  }

  async function handleRelease(transaction: SellerTransaction) {
    const id = transaction.id;
    setActionId(id);
    try {
      await adminApi.releaseSellerTransaction(id);
      setItems((current) => current.filter((item) => item.id !== id));
      setPendingAction(null);
      showToast("Đã giải ngân cho người bán.", "success");
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Không thể duyệt giao dịch.",
        "error",
      );
    } finally {
      setActionId(null);
    }
  }

  async function handleHold(transaction: SellerTransaction) {
    const id = transaction.id;
    setActionId(id);
    try {
      await adminApi.holdSellerTransaction(id);
      setItems((current) => current.filter((item) => item.id !== id));
      setPendingAction(null);
      showToast("Đã chuyển giao dịch sang trạng thái giữ tiền.", "success");
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Không thể giữ giao dịch.",
        "error",
      );
    } finally {
      setActionId(null);
    }
  }

  return (
    <div>
      <AdminPageHeader
        title="Giao dịch chờ duyệt"
        description={
          "Duyệt doanh thu đã thanh toán từ trạng thái đang chờ sang khả dụng cho người bán."
        }
      />

      <section className="neo-card bg-white p-5">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1180px] border-collapse text-left">
            <thead>
              <tr className="border-b-2 border-black">
                <th className="p-3 whitespace-nowrap font-black">
                  Mã giao dịch
                </th>
                <th className="p-3 whitespace-nowrap font-black">Sản phẩm</th>
                <th className="p-3 whitespace-nowrap font-black">Người mua</th>
                <th className="p-3 whitespace-nowrap font-black">Người bán</th>
                <th className="p-3 whitespace-nowrap text-right font-black">
                  Tổng đơn
                </th>
                <th className="p-3 whitespace-nowrap text-right font-black">
                  Phí
                </th>
                <th className="p-3 whitespace-nowrap text-right font-black">
                  Tỷ lệ
                </th>
                <th className="p-3 whitespace-nowrap text-right font-black">
                  Net
                </th>
                <th className="p-3 whitespace-nowrap font-black ">
                  Trạng thái
                </th>
                <th className="p-3 whitespace-nowrap font-black ">
                  Ngày thanh toán
                </th>
                <th className="p-3 whitespace-nowrap text-right font-black ">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody>
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={11} className="p-3">
                    <AdminLoadingState label="ĐANG TẢI GIAO DỊCH..." />
                  </td>
                </tr>
              ) : null}

              {loading && items.length > 0 ? (
                <tr>
                  <td colSpan={11} className="p-3">
                    <p
                      className="text-sm font-black uppercase text-muted"
                      role="status"
                    >
                      Đang cập nhật giao dịch...
                    </p>
                  </td>
                </tr>
              ) : null}

              {items.map((item) => (
                <tr key={item.id} className="border-b-2 border-black align-top">
                  <td
                    className="max-w-[150px] truncate p-3 font-bold"
                    title={item.id}
                  >
                    {item.id}
                  </td>

                  <td className="max-w-[240px] p-3 font-bold">
                    <span className="line-clamp-2 break-words">
                      {item.product?.title ??
                        item.orderItem?.productTitle ??
                        "-"}
                    </span>
                  </td>

                  <td className="max-w-[220px] p-3 font-semibold">
                    <span
                      className="block truncate"
                      title={item.order?.user?.email}
                    >
                      {item.order?.user?.fullName ||
                        item.order?.user?.email ||
                        "-"}
                    </span>
                  </td>

                  <td
                    className="max-w-[200px] truncate p-3 font-semibold"
                    title={item.seller?.shopName}
                  >
                    {item.seller?.shopName ?? "-"}
                  </td>

                  <td className="p-3 text-right font-black tabular-nums">
                    {formatCurrency(item.order?.total ?? item.grossAmount)}
                  </td>

                  <td className="p-3 text-right font-black tabular-nums">
                    {formatCurrency(item.platformFee)}
                  </td>

                  <td className="p-3 text-right font-black tabular-nums">
                    {item.platformFeeRate ?? 0}%
                  </td>

                  <td className="p-3 text-right font-black tabular-nums">
                    {formatCurrency(item.netAmount)}
                  </td>

                  <td className="p-3">
                    <StatusBadge
                      value={item.status}
                      domain="seller_transaction"
                    />
                  </td>

                  <td className="p-3 font-semibold">
                    {item.order?.paidAt
                      ? new Date(item.order.paidAt).toLocaleDateString("vi-VN")
                      : "-"}
                  </td>

                  <td className="p-3">
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="yellow"
                        disabled={actionId === item.id}
                        onClick={() =>
                          setPendingAction({
                            type: "release",
                            transaction: item,
                          })
                        }
                      >
                        <CheckCircle2
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0"
                        />
                        {actionId === item.id ? "Đang xử lý..." : "Duyệt tiền"}
                      </Button>

                      {item.status === "pending" ? (
                        <ActionMenu
                          label={`Thao tác khác cho giao dịch ${item.id}`}
                          items={[
                            {
                              key: "hold",
                              label: "Giữ tiền",
                              icon: (
                                <CirclePause
                                  aria-hidden="true"
                                  className="h-4 w-4"
                                />
                              ),
                              disabled: actionId === item.id,
                              onSelect: () =>
                                setPendingAction({
                                  type: "hold",
                                  transaction: item,
                                }),
                            },
                          ]}
                        />
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!items.length && !loading ? (
          <div className="p-6 text-center font-black uppercase text-muted">
            Không có giao dịch chờ duyệt.
          </div>
        ) : null}
        {!loading ? (
          <Pagination
            page={page}
            totalPages={totalPages}
            disabled={loading}
            onPageChange={setPage}
          />
        ) : null}
      </section>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={
          pendingAction?.type === "release"
            ? "Giải ngân giao dịch này?"
            : "Giữ tiền giao dịch này?"
        }
        description={
          pendingAction?.type === "release"
            ? "Kiểm tra đúng người bán, sản phẩm và số tiền trước khi giải ngân."
            : "Khoản tiền sẽ chưa thể chuyển vào số dư khả dụng của người bán."
        }
        confirmText={
          pendingAction?.type === "release" ? "Giải ngân" : "Giữ tiền"
        }
        variant={pendingAction?.type === "hold" ? "danger" : "default"}
        loading={Boolean(
          pendingAction && actionId === pendingAction.transaction.id,
        )}
        onConfirm={() => {
          if (!pendingAction) return;
          return pendingAction.type === "release"
            ? handleRelease(pendingAction.transaction)
            : handleHold(pendingAction.transaction);
        }}
        onClose={() => {
          if (!actionId) setPendingAction(null);
        }}
      >
        {pendingAction ? (
          <ConfirmationSummary
            items={[
              {
                label: "Người bán",
                value: pendingAction.transaction.seller?.shopName ?? "-",
              },
              {
                label: "Sản phẩm",
                value:
                  pendingAction.transaction.product?.title ??
                  pendingAction.transaction.orderItem?.productTitle ??
                  "-",
              },
              {
                label: "Số tiền thực nhận",
                value: formatCurrency(pendingAction.transaction.netAmount),
              },
              {
                label: "Trạng thái hiện tại",
                value: getStatusLabel(
                  "seller_transaction",
                  pendingAction.transaction.status,
                ),
              },
              {
                label: "Sau thao tác",
                value: pendingAction.type === "release" ? "Khả dụng" : "Bị giữ",
              },
            ]}
            consequence={
              pendingAction.type === "release"
                ? "Khoản tiền sẽ được chuyển vào số dư khả dụng của người bán."
                : "Khoản tiền sẽ chuyển sang trạng thái bị giữ và chưa thể giải ngân."
            }
          />
        ) : null}
      </ConfirmDialog>

      <Toast message={message} type={toastType} />
    </div>
  );
}
