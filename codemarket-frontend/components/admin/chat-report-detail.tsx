"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCheck,
  ImageIcon,
  Lock,
  MessageSquareWarning,
  Pin,
  Play,
  RotateCcw,
  Search,
  Unlock,
  X,
} from "lucide-react";
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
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
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { ImageWithLoading } from "@/components/ui/image-with-loading";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { getUserFacingErrorMessage } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import type { AdminChatReport, AdminChatReportStatus } from "@/types/admin";
import type { ChatMessage } from "@/types/chat";
import { formatChatDateDivider } from "@/utils/date";

type ChatReportDetailProps = {
  reportId: string;
  backHref?: string;
};

type MessageFilter = "all" | "images" | "revoked" | "pinned";

const messageFilters: Array<{ value: MessageFilter; label: string }> = [
  { value: "all", label: "Tất cả" },
  { value: "images", label: "Chỉ ảnh" },
  { value: "revoked", label: "Đã thu hồi" },
  { value: "pinned", label: "Đã ghim" },
];

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

function messageSearchText(message: ChatMessage, role: string) {
  const images = getChatMessageImages(message);
  return [
    message.content,
    message.text,
    role,
    message.isPinned ? "ghim pinned" : "",
    message.isRevoked ? "thu hồi revoked" : "",
    images.length > 0 ? "ảnh image" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function displayChatRole(role: string) {
  return (
    {
      "Người mua": "Người mua",
      "Người bán": "Người bán",
      "Quản trị viên": "Quản trị viên",
      "Hệ thống": "Hệ thống",
      Buyer: "Người mua",
      Seller: "Người bán",
      Admin: "Quản trị viên",
      System: "Hệ thống",
    } as Record<string, string>
  )[role] ?? "Người dùng";
}

function messageMatchesFilter(message: ChatMessage, filter: MessageFilter) {
  if (filter === "images") return getChatMessageImages(message).length > 0;
  if (filter === "revoked") return Boolean(message.isRevoked);
  if (filter === "pinned") return Boolean(message.isPinned);
  return true;
}

function getChatMessageImages(message: ChatMessage) {
  if (message.images?.length) return message.images;
  if (!message.imageUrl) return [];
  return [{ url: message.imageUrl }];
}

function shouldShowDateDivider(current: ChatMessage, previous?: ChatMessage) {
  if (!previous) return true;
  return (
    formatChatDateDivider(current.createdAt) !==
    formatChatDateDivider(previous.createdAt)
  );
}

function HighlightText({ text, query }: { text: string; query: string }) {
  const keyword = query.trim();
  if (!keyword) return <>{text}</>;

  const normalizedText = normalizeText(text);
  const normalizedKeyword = normalizeText(keyword);
  const parts: Array<{ text: string; highlighted: boolean }> = [];
  let cursor = 0;
  let index = normalizedText.indexOf(normalizedKeyword);

  while (index !== -1) {
    if (index > cursor) {
      parts.push({ text: text.slice(cursor, index), highlighted: false });
    }
    parts.push({
      text: text.slice(index, index + keyword.length),
      highlighted: true,
    });
    cursor = index + keyword.length;
    index = normalizedText.indexOf(normalizedKeyword, cursor);
  }

  if (cursor < text.length) {
    parts.push({ text: text.slice(cursor), highlighted: false });
  }

  return (
    <>
      {parts.map((part, index) =>
        part.highlighted ? (
          <mark
            key={`${part.text}-${index}`}
            className="border border-black bg-acid px-1 font-black text-black"
          >
            {part.text}
          </mark>
        ) : (
          <Fragment key={`${part.text}-${index}`}>{part.text}</Fragment>
        ),
      )}
    </>
  );
}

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
  const [messageQuery, setMessageQuery] = useState("");
  const [messageFilter, setMessageFilter] = useState<MessageFilter>("all");
  const [confirmStatus, setConfirmStatus] = useState<
    "RESOLVED" | "REJECTED" | null
  >(null);
  const [confirmLock, setConfirmLock] = useState(false);
  const [previewImage, setPreviewImage] = useState<{
    src: string;
    alt: string;
  } | null>(null);
  const loadOlderTriggerRef = useRef<HTMLDivElement | null>(null);
  const historyScrollRootRef = useRef<HTMLDivElement | null>(null);
  const messageLoadingRef = useRef(false);

  const messages = useMemo(() => report?.conversation.messages ?? [], [report]);
  const messagePage = report?.conversation.messagePage;
  const filteredMessages = useMemo(() => {
    const query = normalizeText(messageQuery.trim());
    return messages.filter((message) => {
      const role = report ? chatMessageRole(report, message) : "";
      if (!messageMatchesFilter(message, messageFilter)) return false;
      if (!query) return true;
      return normalizeText(messageSearchText(message, role)).includes(query);
    });
  }, [messageFilter, messageQuery, messages, report]);
  const reporterIsBuyer = report?.reporterId === report?.conversation.buyerId;
  const reportedUser = report
    ? reporterIsBuyer
      ? report.conversation.seller.user
      : report.conversation.buyer
    : null;

  useEffect(() => {
    if (!report?.id) return;

    window.requestAnimationFrame(() => {
      const root = historyScrollRootRef.current;
      if (!root) return;
      root.scrollTop = root.scrollHeight;
    });
  }, [report?.id]);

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
        getUserFacingErrorMessage(
          loadError,
          "Không thể tải chi tiết báo cáo tin nhắn.",
        ),
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDetail();
  }, [reportId]);

  const loadOlderMessages = useCallback(async () => {
    if (!report?.conversation.messagePage?.nextCursor) return;
    if (messageLoadingRef.current) return;
    const root = historyScrollRootRef.current;
    const previousScrollHeight = root?.scrollHeight ?? 0;
    const previousScrollTop = root?.scrollTop ?? 0;

    try {
      messageLoadingRef.current = true;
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
      window.requestAnimationFrame(() => {
        const nextRoot = historyScrollRootRef.current;
        if (!nextRoot) return;
        nextRoot.scrollTop =
          nextRoot.scrollHeight - previousScrollHeight + previousScrollTop;
      });
    } catch (loadError) {
      showToast(
        getUserFacingErrorMessage(loadError, "Không thể tải tin nhắn cũ."),
        "error",
      );
    } finally {
      messageLoadingRef.current = false;
      setMessageLoading(false);
    }
  }, [report?.conversation.messagePage?.nextCursor, report?.id]);

  useEffect(() => {
    const target = loadOlderTriggerRef.current;
    const root = historyScrollRootRef.current;
    if (!target || !messagePage?.hasMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadOlderMessages();
        }
      },
      {
        root,
        rootMargin: "160px 0px 0px 0px",
        threshold: 0.1,
      },
    );

    observer.observe(target);

    return () => {
      observer.disconnect();
    };
  }, [loadOlderMessages, messagePage?.hasMore]);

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
        getUserFacingErrorMessage(
          updateError,
          "Không thể cập nhật báo cáo tin nhắn.",
        ),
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
        getUserFacingErrorMessage(
          lockError,
          "Không thể cập nhật trạng thái khóa cuộc trò chuyện.",
        ),
        "error",
      );
    } finally {
      setActionLoading(false);
    }
  }

  if (loading) {
    return <AdminLoadingState label="ĐANG TẢI CHI TIẾT BÁO CÁO TIN NHẮN..." />;
  }

  if (error) {
    return (
      <AdminErrorState
        message={error || "Không thể tải chi tiết báo cáo tin nhắn."}
        retryText="Thử lại"
        onRetry={() => void loadDetail()}
      />
    );
  }

  if (!report) {
    return <AdminEmptyState title="Không tìm thấy báo cáo tin nhắn." />;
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
                  Báo cáo tin nhắn
                </p>
                <h1 className="neo-page-title break-words">
                  {report.conversation.product.title}
                </h1>
              </div>
            </div>
            <p className="mt-3 break-all text-sm font-bold text-muted">
              Mã cuộc trò chuyện: {report.conversationId}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusBadge
              value={report.status}
              domain="chat_report"
              label={chatReportStatusLabels[report.status] ?? "Không xác định"}
            />
            {report.conversation.isLocked ? (
              <StatusBadge
                value="blocked"
                presentation={{ label: "Đã khóa cuộc trò chuyện", variant: "danger" }}
              />
            ) : (
              <StatusBadge
                value="active"
                presentation={{ label: "Đang mở", variant: "success" }}
              />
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
            <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
          </Link>
          <InfoCard
            label="Giá"
            value={formatCurrency(report.conversation.product.price)}
          />
          <InfoCard
            label="Người mua"
            value={`${displayChatUserName(report.conversation.buyer)} - ${report.conversation.buyer.email}`}
          />
          <InfoCard
            label="Người bán"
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
                  <Play aria-hidden="true" className="h-4 w-4 shrink-0" />
                  Chuyển sang xử lý
                </Button>
              ) : null}
              {report.status === "OPEN" || report.status === "PROCESSING" ? (
                <>
                  <Button
                    type="button"
                    variant="yellow"
                    disabled={actionLoading}
                    onClick={() => setConfirmStatus("RESOLVED")}
                  >
                    <Check aria-hidden="true" className="h-4 w-4 shrink-0" />
                    Giải quyết
                  </Button>
                  <Button
                    type="button"
                    variant="pink"
                    disabled={actionLoading}
                    onClick={() => setConfirmStatus("REJECTED")}
                  >
                    <X aria-hidden="true" className="h-4 w-4 shrink-0" />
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
                  <RotateCcw aria-hidden="true" className="h-4 w-4 shrink-0" />
                  Mở lại
                </Button>
              )}
            </div>
          </div>

          <div className="neo-card bg-white p-4">
            <p className="text-sm font-black uppercase">Khóa cuộc trò chuyện</p>
            <p className="mt-2 text-sm font-semibold text-muted">
              Khi khóa, người mua và người bán vẫn xem được lịch sử nhưng không thể gửi
              thêm tin nhắn.
            </p>
            <textarea
              value={lockReason}
              onChange={(event) => setLockReason(event.target.value)}
              rows={3}
              disabled={report.conversation.isLocked}
              className="mt-3 w-full border-2 border-black bg-white p-3 text-sm font-semibold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid disabled:opacity-60"
              placeholder="Lý do khóa cuộc trò chuyện"
            />
            <Button
              type="button"
              variant={report.conversation.isLocked ? "secondary" : "pink"}
              className="mt-3"
              disabled={actionLoading}
              onClick={() => {
                if (report.conversation.isLocked) void toggleLock();
                else setConfirmLock(true);
              }}
            >
              {report.conversation.isLocked ? (
                <>
                  <Unlock aria-hidden="true" className="h-4 w-4" />
                  Mở khóa cuộc trò chuyện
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
                Lịch sử tin nhắn (chỉ xem)
              </p>
              <span className="text-xs font-black uppercase text-muted">
                {filteredMessages.length}/{messages.length} tin nhắn đang hiển
                thị
              </span>
            </div>
            <div className="mb-4 grid gap-3 border-2 border-black bg-white p-3 shadow-brutal-sm lg:grid-cols-[1fr_auto] lg:items-center">
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-black"
                />
                <Input
                  value={messageQuery}
                  onChange={(event) => setMessageQuery(event.target.value)}
                  className="pl-9"
                  placeholder="Tìm trong cuộc trò chuyện"
                  aria-label="Tìm trong lịch sử tin nhắn"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {messageFilters.map((filter) => (
                  <button
                    key={filter.value}
                    type="button"
                    onClick={() => setMessageFilter(filter.value)}
                    className={`border-2 border-black px-3 py-2 text-xs font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 ${
                      messageFilter === filter.value
                        ? "bg-acid"
                        : "bg-paper hover:bg-white"
                    }`}
                    aria-pressed={messageFilter === filter.value}
                  >
                    {filter.label}
                  </button>
                ))}
              </div>
            </div>
            {report.conversation.isLocked ? (
              <div className="mb-4 border-2 border-black bg-punch p-3 text-sm font-black uppercase shadow-brutal-sm">
                Cuộc trò chuyện đã bị khóa bởi quản trị viên.
              </div>
            ) : null}
            {messages.length === 0 ? (
              <AdminEmptyState title="Cuộc trò chuyện chưa có tin nhắn." />
            ) : (
              <div
                data-chat-history-scroll-root
                ref={historyScrollRootRef}
                className="max-h-[42rem] space-y-3 overflow-y-auto border-2 border-black bg-white p-3"
              >
                <div ref={loadOlderTriggerRef} className="h-1" />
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
                {filteredMessages.length === 0 ? (
                  <div className="border-2 border-black bg-paper p-4 text-center text-sm font-black uppercase shadow-brutal-sm">
                    Không tìm thấy tin nhắn phù hợp.
                  </div>
                ) : null}
                {filteredMessages.map((message, index) => {
                  const role = chatMessageRole(report, message);
                  const isBuyer = role === "Người mua";
                  const previousMessage = filteredMessages[index - 1];
                  const content = message.content ?? message.text ?? "";
                  const messageImages = getChatMessageImages(message);
                  return (
                    <Fragment key={message.id}>
                      {shouldShowDateDivider(message, previousMessage) ? (
                        <div className="sticky min-w-28 text-center top-2 z-10 mx-auto w-fit border-2 border-black bg-paper px-3 py-1 text-xs font-black uppercase">
                          {formatChatDateDivider(message.createdAt)}
                        </div>
                      ) : null}
                      <div
                        className={`flex ${isBuyer ? "justify-start" : "justify-end"}`}
                      >
                        <div
                          className={`max-w-[min(90%,40rem)] border-2 border-black p-3 shadow-brutal-sm ${
                            isBuyer ? "bg-white" : "bg-acid"
                          }`}
                        >
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`border-2 border-black px-2 py-1 text-[11px] font-black uppercase shadow-brutal-sm ${
                                  isBuyer ? "bg-surface" : "bg-white"
                                }`}
                              >
                                {displayChatRole(role)}
                              </span>
                              {message.isPinned ? (
                                <span className="inline-flex items-center gap-1 border-2 border-black bg-acid px-2 py-1 text-[11px] font-black uppercase shadow-brutal-sm">
                                  <Pin
                                    aria-hidden="true"
                                    className="h-3.5 w-3.5"
                                  />
                                  Đã ghim
                                </span>
                              ) : null}
                              {message.isRevoked ? (
                                <span className="inline-flex items-center gap-1 border-2 border-black bg-paper px-2 py-1 text-[11px] font-black uppercase shadow-brutal-sm">
                                  <RotateCcw
                                    aria-hidden="true"
                                    className="h-3.5 w-3.5"
                                  />
                                  Đã thu hồi
                                </span>
                              ) : null}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] font-black uppercase text-muted">
                              <TimeText value={message.createdAt} />
                              <span className="inline-flex items-center gap-1">
                                <CheckCheck
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5"
                                />
                                {message.isRead ? "Đã đọc" : "Chưa đọc"}
                              </span>
                            </div>
                          </div>

                          {message.isRevoked ? (
                            <div className="my-2">
                              <p className="text-sm font-black uppercase italic text-muted">
                                Tin nhắn đã được thu hồi.
                              </p>
                              <p className="mt-1 text-xs font-bold uppercase text-muted">
                                Thu hồi lúc{" "}
                                <TimeText value={message.revokedAt} /> bởi{" "}
                                {message.revokedBy ?? "-"}
                              </p>
                              {content || messageImages.length > 0 ? (
                                <div className="mt-3 border-2 border-black bg-white p-3">
                                  <p className="mb-2 text-xs font-black uppercase text-muted">
                                    Nội dung gốc (kiểm tra)
                                  </p>
                                  {content ? (
                                    <p className="whitespace-pre-wrap break-words text-sm font-semibold leading-6">
                                      <HighlightText
                                        text={content}
                                        query={messageQuery}
                                      />
                                    </p>
                                  ) : null}
                                  {messageImages.length > 0 ? (
                                    <ChatImageGallery
                                      images={messageImages}
                                      altPrefix="Ảnh gốc trong tin nhắn đã thu hồi"
                                      onPreview={(src, alt) =>
                                        setPreviewImage({ src, alt })
                                      }
                                    />
                                  ) : null}
                                </div>
                              ) : null}
                            </div>
                          ) : (
                            <>
                              {content ? (
                                <p className="whitespace-pre-wrap break-words text-sm font-semibold leading-6">
                                  <HighlightText
                                    text={content}
                                    query={messageQuery}
                                  />
                                </p>
                              ) : null}
                              {messageImages.length > 0 ? (
                                <ChatImageGallery
                                  images={messageImages}
                                  altPrefix="Ảnh trong tin nhắn"
                                  onPreview={(src, alt) =>
                                    setPreviewImage({ src, alt })
                                  }
                                />
                              ) : null}
                            </>
                          )}
                        </div>
                      </div>
                    </Fragment>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      <Dialog
        open={Boolean(previewImage)}
        title="Xem ảnh trong tin nhắn"
        size="5xl"
        onClose={() => setPreviewImage(null)}
      >
        {previewImage ? (
          <div className="border-2 border-black bg-paper p-3">
            <ImageWithLoading
              src={previewImage.src}
              alt={previewImage.alt}
              wrapperClassName="max-h-[75vh] w-full"
              className="max-h-[75vh] w-full object-contain"
            />
          </div>
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={Boolean(confirmStatus)}
        title={
          confirmStatus === "RESOLVED"
            ? "Giải quyết báo cáo này?"
            : "Từ chối báo cáo này?"
        }
        description={
          confirmStatus === "RESOLVED"
            ? "Báo cáo sẽ được đánh dấu đã giải quyết theo ghi chú của quản trị viên."
            : "Báo cáo sẽ được đóng với kết quả từ chối."
        }
        confirmText={
          confirmStatus === "RESOLVED"
            ? "Giải quyết báo cáo"
            : "Từ chối báo cáo"
        }
        variant={confirmStatus === "REJECTED" ? "danger" : "default"}
        loading={actionLoading}
        onConfirm={() => {
          if (!confirmStatus) return;
          return updateStatus(confirmStatus).then(() => setConfirmStatus(null));
        }}
        onClose={() => {
          if (!actionLoading) setConfirmStatus(null);
        }}
      >
        <div className="border-2 border-black bg-paper p-3 text-sm font-bold shadow-brutal-sm">
          <p>
            Người bị báo cáo:{" "}
            {reportedUser ? displayChatUserName(reportedUser) : "-"}
          </p>
          <p>
            Trạng thái hiện tại:{" "}
            {chatReportStatusLabels[report.status] ?? "Không xác định"}
          </p>
        </div>
      </ConfirmDialog>
      <ConfirmDialog
        open={confirmLock}
        title="Khóa cuộc trò chuyện này?"
        description="Người mua và người bán vẫn xem được lịch sử nhưng sẽ không thể gửi thêm tin nhắn."
        confirmText="Khóa cuộc trò chuyện"
        variant="danger"
        loading={actionLoading}
        onConfirm={() => toggleLock().then(() => setConfirmLock(false))}
        onClose={() => {
          if (!actionLoading) setConfirmLock(false);
        }}
      />
      <Toast message={toast} type={toastType} />
    </div>
  );
}

function ChatImageThumbnail({
  src,
  alt,
  onPreview,
}: {
  src: string;
  alt: string;
  onPreview: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPreview}
      className="mt-2 block w-fit max-w-full border-2 border-black bg-white p-1 transition hover:bg-paper focus:outline-none focus:ring-4 focus:ring-acid"
      aria-label="Xem ảnh lớn"
    >
      <ImageWithLoading
        src={src}
        alt={alt}
        wrapperClassName="h-48 w-52 max-w-full"
        className="h-48 w-52 max-w-full object-contain"
      />
    </button>
  );
}

function ChatImageGallery({
  images,
  altPrefix,
  onPreview,
}: {
  images: Array<{
    url: string;
    mimeType?: string | null;
    size?: number | null;
  }>;
  altPrefix: string;
  onPreview: (src: string, alt: string) => void;
}) {
  return (
    <div
      className={`mt-2 grid gap-2 ${
        images.length === 1 ? "grid-cols-1" : "grid-cols-2"
      }`}
    >
      {images.slice(0, 10).map((image, index) => (
        <ChatImageThumbnail
          key={`${image.url}-${index}`}
          src={image.url}
          alt={`${altPrefix} ${index + 1}`}
          onPreview={() => onPreview(image.url, `${altPrefix} ${index + 1}`)}
        />
      ))}
    </div>
  );
}
