"use client";

import Link from "next/link";
import { ArrowLeft, Lock, MessageSquareWarning, Unlock } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import {
  chatMessageRole,
  chatReportStatusLabels,
  displayChatUserName,
  InfoCard,
  TimeText,
} from "@/components/admin/chat-report-shared";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button, buttonClassName } from "@/components/ui/button";
import { ImageWithLoading } from "@/components/ui/image-with-loading";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { formatCurrency } from "@/lib/utils";
import type { AdminChatReport, AdminChatReportStatus } from "@/types/admin";

type ChatReportDetailProps = {
  reportId: string;
  backHref?: string;
};

export function ChatReportDetail({
  reportId,
  backHref = "/admin/chat-reports",
}: ChatReportDetailProps) {
  const [report, setReport] = useState<AdminChatReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [messageLoading, setMessageLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [adminNote, setAdminNote] = useState("");
  const [lockReason, setLockReason] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  const messages = useMemo(() => report?.conversation.messages ?? [], [report]);
  const messagePage = report?.conversation.messagePage;
  const reporterIsBuyer = report?.reporterId === report?.conversation.buyerId;
  const reportedUser = report
    ? reporterIsBuyer
      ? report.conversation.seller.user
      : report.conversation.buyer
    : null;

  function showToast(message: string, type: "success" | "error" = "success") {
    setToastType(type);
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  }

  async function loadDetail() {
    try {
      setError("");
      setLoading(true);
      const detail = await adminApi.chatReport(reportId, { messageLimit: 50 });
      setReport(detail);
      setAdminNote(detail.adminNote ?? "");
      setLockReason(detail.conversation.lockReason ?? "");
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Không thể tải chi tiết báo cáo chat.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDetail();
  }, [reportId]);

  async function loadOlderMessages() {
    if (!report?.conversation.messagePage?.nextCursor) return;

    try {
      setMessageLoading(true);
      const detail = await adminApi.chatReport(report.id, {
        messageLimit: 50,
        beforeMessageId: report.conversation.messagePage.nextCursor,
      });
      const olderMessages = detail.conversation.messages ?? [];
      setReport((current) => {
        if (!current) return current;
        const currentMessages = current.conversation.messages ?? [];
        const currentIds = new Set(
          currentMessages.map((message) => message.id),
        );
        return {
          ...current,
          conversation: {
            ...current.conversation,
            messages: [
              ...olderMessages.filter((message) => !currentIds.has(message.id)),
              ...currentMessages,
            ],
            messagePage: detail.conversation.messagePage,
          },
        };
      });
    } catch (loadError) {
      showToast(
        loadError instanceof Error
          ? loadError.message
          : "Không thể tải tin nhắn cũ.",
        "error",
      );
    } finally {
      setMessageLoading(false);
    }
  }

  async function updateStatus(status: AdminChatReportStatus) {
    if (!report) return;

    try {
      setActionLoading(true);
      const next = await adminApi.updateChatReportStatus(report.id, {
        status,
        adminNote,
      });
      setReport((current) =>
        current
          ? {
              ...next,
              conversation: {
                ...next.conversation,
                messages: current.conversation.messages,
                messagePage: current.conversation.messagePage,
              },
            }
          : next,
      );
      setAdminNote(next.adminNote ?? "");
      showToast("Đã cập nhật trạng thái báo cáo.");
    } catch (updateError) {
      showToast(
        updateError instanceof Error
          ? updateError.message
          : "Không thể cập nhật báo cáo chat.",
        "error",
      );
    } finally {
      setActionLoading(false);
    }
  }

  async function toggleLock() {
    if (!report) return;

    try {
      setActionLoading(true);
      const conversation = report.conversation.isLocked
        ? await adminApi.unlockChatConversation(report.conversation.id)
        : await adminApi.lockChatConversation(
            report.conversation.id,
            lockReason,
          );
      setReport((current) =>
        current
          ? {
              ...current,
              conversation: {
                ...conversation,
                messages: current.conversation.messages,
                messagePage: current.conversation.messagePage,
              },
            }
          : current,
      );
      showToast(
        conversation.isLocked
          ? "Đã khóa cuộc trò chuyện."
          : "Đã mở khóa cuộc trò chuyện.",
      );
    } catch (lockError) {
      showToast(
        lockError instanceof Error
          ? lockError.message
          : "Không thể cập nhật trạng thái khóa chat.",
        "error",
      );
    } finally {
      setActionLoading(false);
    }
  }

  if (loading) {
    return <AdminLoadingState label="ĐANG TẢI CHI TIẾT BÁO CÁO CHAT..." />;
  }

  if (error) {
    return (
      <AdminErrorState
        message={error || "Không thể tải chi tiết báo cáo chat."}
        retryText="Thử lại"
        onRetry={() => void loadDetail()}
      />
    );
  }

  if (!report) {
    return <AdminEmptyState title="Không tìm thấy báo cáo chat." />;
  }

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
          <div className="min-w-0">
            <Link
              href={backHref}
              className={buttonClassName("secondary", "mb-4 w-fit")}
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              Quay lại danh sách
            </Link>
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
                <MessageSquareWarning aria-hidden="true" className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-black uppercase text-black">
                  Báo cáo chat
                </p>
                <h1 className="neo-page-title break-words">
                  {report.conversation.product.title}
                </h1>
              </div>
            </div>
            <p className="mt-3 break-all text-sm font-bold text-muted">
              Conversation ID: {report.conversationId}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusBadge
              value={report.status}
              label={chatReportStatusLabels[report.status]}
            />
            {report.conversation.isLocked ? (
              <StatusBadge value="blocked" label="Đã khóa chat" />
            ) : (
              <StatusBadge value="active" label="Đang mở" />
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[320px_1fr]">
        <aside className="space-y-4">
          <div className="overflow-hidden border-2 border-black bg-paper shadow-brutal-sm">
            <ImageWithLoading
              src={
                report.conversation.product.thumbnailUrl ||
                "/placeholder-product.png"
              }
              alt={report.conversation.product.title}
              wrapperClassName="aspect-square w-full"
              className="aspect-square w-full object-cover"
            />
          </div>
          <Link
            href={`/products/${report.conversation.product.slug}`}
            className={buttonClassName("yellow", "w-full")}
          >
            Xem sản phẩm
          </Link>
          <InfoCard
            label="Giá"
            value={formatCurrency(report.conversation.product.price)}
          />
          <InfoCard
            label="Buyer"
            value={`${displayChatUserName(report.conversation.buyer)} - ${report.conversation.buyer.email}`}
          />
          <InfoCard
            label="Seller"
            value={`${
              report.conversation.seller.shopName ||
              displayChatUserName(report.conversation.seller.user)
            } - ${report.conversation.seller.user.email}`}
          />
          <InfoCard
            label="Người báo cáo"
            value={`${displayChatUserName(report.reporter)} - ${report.reporter.email}`}
          />
          <InfoCard
            label="Người bị báo cáo"
            value={
              reportedUser
                ? `${displayChatUserName(reportedUser)} - ${reportedUser.email}`
                : "-"
            }
          />
          <InfoCard
            label="Ngày tạo"
            value={<TimeText value={report.createdAt} />}
          />
        </aside>

        <section className="min-w-0 space-y-5">
          <div className="neo-card bg-surface p-4">
            <p className="text-sm font-black uppercase">Lý do báo cáo</p>
            <p className="mt-2 whitespace-pre-wrap break-words font-semibold">
              {report.reason}
            </p>
          </div>

          <div className="neo-card bg-paper p-4">
            <p className="text-sm font-black uppercase">Xử lý báo cáo</p>
            <textarea
              value={adminNote}
              onChange={(event) => setAdminNote(event.target.value)}
              rows={4}
              className="mt-3 w-full border-2 border-black bg-white p-3 text-sm font-semibold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
              placeholder="Ghi chú nội bộ"
            />
            <div className="mt-3 flex flex-wrap gap-2">
              {report.status === "OPEN" ? (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={actionLoading}
                  onClick={() => void updateStatus("PROCESSING")}
                >
                  Chuyển sang xử lý
                </Button>
              ) : null}
              {report.status === "OPEN" || report.status === "PROCESSING" ? (
                <>
                  <Button
                    type="button"
                    variant="yellow"
                    disabled={actionLoading}
                    onClick={() => void updateStatus("RESOLVED")}
                  >
                    Giải quyết
                  </Button>
                  <Button
                    type="button"
                    variant="pink"
                    disabled={actionLoading}
                    onClick={() => void updateStatus("REJECTED")}
                  >
                    Từ chối
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={actionLoading}
                  onClick={() => void updateStatus("OPEN")}
                >
                  Mở lại
                </Button>
              )}
            </div>
          </div>

          <div className="neo-card bg-white p-4">
            <p className="text-sm font-black uppercase">Khóa cuộc trò chuyện</p>
            <p className="mt-2 text-sm font-semibold text-muted">
              Khi khóa, buyer và seller vẫn xem được lịch sử nhưng không thể gửi
              thêm tin nhắn.
            </p>
            <textarea
              value={lockReason}
              onChange={(event) => setLockReason(event.target.value)}
              rows={3}
              disabled={report.conversation.isLocked}
              className="mt-3 w-full border-2 border-black bg-white p-3 text-sm font-semibold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid disabled:opacity-60"
              placeholder="Lý do khóa chat"
            />
            <Button
              type="button"
              variant={report.conversation.isLocked ? "secondary" : "pink"}
              className="mt-3"
              disabled={actionLoading}
              onClick={() => void toggleLock()}
            >
              {report.conversation.isLocked ? (
                <>
                  <Unlock aria-hidden="true" className="h-4 w-4" />
                  Mở khóa chat
                </>
              ) : (
                <>
                  <Lock aria-hidden="true" className="h-4 w-4" />
                  Khóa cuộc trò chuyện
                </>
              )}
            </Button>
          </div>

          <div className="neo-card bg-surface p-4">
            <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <p className="text-sm font-black uppercase">
                Lịch sử chat chỉ đọc
              </p>
              <span className="text-xs font-black uppercase text-muted">
                {messages.length} tin nhắn đang hiển thị
              </span>
            </div>
            {report.conversation.isLocked ? (
              <div className="mb-4 border-2 border-black bg-punch p-3 text-sm font-black uppercase shadow-brutal-sm">
                Cuộc trò chuyện đã bị khóa bởi quản trị viên.
              </div>
            ) : null}
            {messages.length === 0 ? (
              <AdminEmptyState title="Cuộc trò chuyện chưa có tin nhắn." />
            ) : (
              <div className="max-h-[42rem] space-y-3 overflow-y-auto border-2 border-black bg-white p-3">
                {messagePage?.hasMore ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="mx-auto flex"
                    disabled={messageLoading}
                    onClick={() => void loadOlderMessages()}
                  >
                    {messageLoading ? "Đang tải..." : "Tải tin nhắn cũ hơn"}
                  </Button>
                ) : null}
                {messages.map((message) => {
                  const role = chatMessageRole(report, message);
                  const isBuyer = role === "Buyer";
                  return (
                    <div
                      key={message.id}
                      className={`flex ${isBuyer ? "justify-start" : "justify-end"}`}
                    >
                      <div
                        className={`max-w-[min(90%,40rem)] border-2 border-black p-3 shadow-brutal-sm ${
                          isBuyer ? "bg-white" : "bg-acid"
                        }`}
                      >
                        <p className="mb-2 text-xs font-black uppercase text-muted">
                          {role} - <TimeText value={message.createdAt} /> -{" "}
                          {message.isRead ? "Đã đọc" : "Chưa đọc"}
                        </p>
                        {message.isRevoked ? (
                          <p className="mb-2 border-2 border-black bg-paper px-2 py-1 text-xs font-black uppercase shadow-brutal-sm">
                            Đã thu hồi lúc{" "}
                            <TimeText value={message.revokedAt} /> bởi{" "}
                            {message.revokedBy ?? "-"}
                          </p>
                        ) : null}
                        {message.content ? (
                          <p className="whitespace-pre-wrap break-words text-sm font-semibold leading-6">
                            {message.content}
                          </p>
                        ) : null}
                        {message.imageUrl ? (
                          <ImageWithLoading
                            src={message.imageUrl}
                            alt="Ảnh trong chat"
                            wrapperClassName="mt-2 max-h-64 w-full border-2 border-black"
                            className="max-h-64 w-full object-contain"
                          />
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      <Toast message={toast} type={toastType} />
    </div>
  );
}
