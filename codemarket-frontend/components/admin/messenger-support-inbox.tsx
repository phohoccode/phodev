"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Bot,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  Search,
  Send,
  UserRound,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { MessengerPageAiControl } from "@/components/admin/messenger-page-ai-control";
import { useFullscreenWorkspace } from "@/components/layout/use-fullscreen-workspace";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionMenu, type ActionMenuItem } from "@/components/ui/action-menu";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Toast } from "@/components/ui/toast";
import { messengerAdminApi } from "@/lib/messenger-admin";
import {
  MESSENGER_CONVERSATION_STATUSES,
  getMessengerAdminErrorMessage,
  getMessengerConversationStatusLabel,
  getMessengerDeliveryStatusLabel,
  getMessengerHandoffReasonLabel,
  getMessengerMessageSenderLabel,
} from "@/lib/messenger-admin-copy";
import { cn } from "@/lib/utils";
import type {
  MessengerConversation,
  MessengerConversationDetail,
  MessengerConversationStatus,
  MessengerPageSetting,
} from "@/types/messenger-admin";

type ActionFeedback = {
  successMessage: string;
  errorMessage: string;
};

type ConfirmAction = ActionFeedback & {
  title: string;
  description: string;
  confirmText: string;
  loadingText: string;
  variant?: "default" | "danger";
  run: () => Promise<unknown>;
};

export function MessengerSupportInbox() {
  const { user } = useAuth();
  const [items, setItems] = useState<MessengerConversation[]>([]);
  const [detail, setDetail] = useState<MessengerConversationDetail | null>(
    null,
  );
  const [pages, setPages] = useState<MessengerPageSetting[]>([]);
  const [status, setStatus] = useState<MessengerConversationStatus | "">(
    "HUMAN_REQUIRED",
  );
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [olderLoading, setOlderLoading] = useState(false);
  const [pageSettingsLoading, setPageSettingsLoading] = useState(true);
  const [pageSettingsError, setPageSettingsError] = useState(false);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  }>({ message: "", type: "success" });
  const [mobileDetailVisible, setMobileDetailVisible] = useState(false);
  const [actionMenuOpen, setActionMenuOpen] = useState(false);
  const pageAiTriggerRef = useRef<HTMLButtonElement>(null);
  const restorePageAiTriggerFocusRef = useRef(false);
  const messageListRef = useRef<HTMLDivElement>(null);
  const replyInputRef = useRef<HTMLTextAreaElement>(null);
  const detailRef = useRef(detail);
  const pendingScrollToBottomRef = useRef(false);
  const pendingHistoryAnchorRef = useRef<{
    conversationId: string;
    scrollHeight: number;
    scrollTop: number;
  } | null>(null);
  detailRef.current = detail;
  const { isFullscreen, changeFullscreen } = useFullscreenWorkspace(
    messageListRef,
    { disableEscape: Boolean(confirm) || actionMenuOpen },
  );

  useEffect(() => {
    if (confirm || !restorePageAiTriggerFocusRef.current) return;
    restorePageAiTriggerFocusRef.current = false;
    window.requestAnimationFrame(() => pageAiTriggerRef.current?.focus());
  }, [confirm]);

  const resizeComposer = useCallback(() => {
    const textarea = replyInputRef.current;
    if (!textarea) return;

    if (isFullscreen) {
      textarea.style.removeProperty("height");
      textarea.style.removeProperty("min-height");
      textarea.style.removeProperty("max-height");
      textarea.style.removeProperty("overflow-y");
      return;
    }

    textarea.style.minHeight = "2.75rem";
    textarea.style.maxHeight = "8rem";
    textarea.style.height = "auto";
    const nextHeight = Math.min(Math.max(textarea.scrollHeight, 44), 128);
    textarea.style.height = `${nextHeight}px`;
    textarea.style.overflowY = textarea.scrollHeight > 128 ? "auto" : "hidden";
  }, [isFullscreen]);

  const notify = useCallback(
    (message: string, type: "success" | "error" = "success") => {
      setToast({ message, type });
      window.setTimeout(
        () => setToast((current) => ({ ...current, message: "" })),
        2800,
      );
    },
    [],
  );

  const loadList = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setListError("");
      }
      try {
        const result = await messengerAdminApi.conversations({
          status,
          q: query.trim() || undefined,
          page,
          limit: 20,
        });
        setItems(result.items);
        setTotalPages(result.totalPages);
        setListError("");
        if (detail) {
          const refreshed = result.items.find((item) => item.id === detail.id);
          if (refreshed)
            setDetail((current) =>
              current ? { ...current, ...refreshed } : current,
            );
        }
      } catch (error) {
        if (!silent) {
          setListError(
            getMessengerAdminErrorMessage(
              error,
              "Không thể tải danh sách hội thoại. Vui lòng thử lại.",
            ),
          );
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [detail?.id, page, query, status],
  );

  const loadDetail = useCallback(async (id: string, silent = false) => {
    const previousDetail = detailRef.current;
    const previousLatestMessageId =
      previousDetail?.id === id
        ? previousDetail.messages[previousDetail.messages.length - 1]?.id
        : undefined;
    if (!silent) {
      pendingScrollToBottomRef.current = true;
      setDetail(null);
      setDetailError("");
      setDetailLoading(true);
    }
    try {
      const result = await messengerAdminApi.conversation(id);
      const latestMessageId = result.messages[result.messages.length - 1]?.id;
      if (
        !silent ||
        (previousLatestMessageId !== latestMessageId &&
          messageListRef.current &&
          messageListRef.current.scrollHeight -
            messageListRef.current.scrollTop -
            messageListRef.current.clientHeight <
            120)
      ) {
        pendingScrollToBottomRef.current = true;
      }
      setDetail(result);
      setDetailError("");
    } catch (error) {
      if (!silent) {
        setDetailError(
          getMessengerAdminErrorMessage(
            error,
            "Không thể tải nội dung cuộc trò chuyện. Vui lòng chọn lại hoặc thử lại sau.",
          ),
        );
      }
    } finally {
      if (!silent) setDetailLoading(false);
    }
  }, []);

  const loadPages = useCallback(async () => {
    setPageSettingsLoading(true);
    setPageSettingsError(false);
    try {
      setPages(await messengerAdminApi.pages());
    } catch {
      setPageSettingsError(true);
    } finally {
      setPageSettingsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [status, page]);

  useEffect(() => {
    void loadPages();
  }, [loadPages]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void loadList(true);
      if (detail?.id) void loadDetail(detail.id, true);
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [detail?.id, loadDetail, loadList]);

  async function runAction(
    run: () => Promise<unknown>,
    feedback: ActionFeedback,
  ) {
    setBusy(true);
    try {
      await run();
      notify(feedback.successMessage);
      await Promise.all([
        loadList(true),
        detail?.id ? loadDetail(detail.id, true) : Promise.resolve(),
      ]);
    } catch (error) {
      notify(
        getMessengerAdminErrorMessage(error, feedback.errorMessage),
        "error",
      );
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  async function sendReply(event: React.FormEvent) {
    event.preventDefault();
    if (!detail || !reply.trim()) return;
    const text = reply.trim();
    setBusy(true);
    setSendingReply(true);
    try {
      await messengerAdminApi.reply(detail.id, text, crypto.randomUUID());
      setReply("");
      pendingScrollToBottomRef.current = true;
      await loadDetail(detail.id, true);
      await loadList(true);
    } catch (error) {
      notify(
        getMessengerAdminErrorMessage(
          error,
          "Không thể gửi tin nhắn tới khách trên Messenger. Vui lòng thử lại.",
        ),
        "error",
      );
      await loadDetail(detail.id, true);
    } finally {
      setBusy(false);
      setSendingReply(false);
    }
  }

  async function loadOlder() {
    if (!detail?.nextCursor) return;
    const conversationId = detail.id;
    setOlderLoading(true);
    try {
      const older = await messengerAdminApi.conversation(
        conversationId,
        detail.nextCursor,
      );
      const messageList = messageListRef.current;
      if (messageList && detailRef.current?.id === conversationId) {
        pendingHistoryAnchorRef.current = {
          conversationId,
          scrollHeight: messageList.scrollHeight,
          scrollTop: messageList.scrollTop,
        };
      }
      setDetail((current) =>
        current?.id === conversationId
          ? {
              ...current,
              messages: [...older.messages, ...current.messages],
              nextCursor: older.nextCursor,
            }
          : current,
      );
    } catch (error) {
      pendingHistoryAnchorRef.current = null;
      notify(
        getMessengerAdminErrorMessage(
          error,
          "Không thể tải tin nhắn cũ hơn. Vui lòng thử lại.",
        ),
        "error",
      );
    } finally {
      setOlderLoading(false);
    }
  }

  const lastMessageId = detail
    ? detail.messages[detail.messages.length - 1]?.id
    : undefined;

  useLayoutEffect(() => {
    const messageList = messageListRef.current;
    if (!messageList || !detail) return;

    const historyAnchor = pendingHistoryAnchorRef.current;
    if (historyAnchor?.conversationId === detail.id) {
      messageList.scrollTop =
        messageList.scrollHeight -
        historyAnchor.scrollHeight +
        historyAnchor.scrollTop;
      pendingHistoryAnchorRef.current = null;
      return;
    }

    if (pendingScrollToBottomRef.current) {
      messageList.scrollTop = messageList.scrollHeight;
      pendingScrollToBottomRef.current = false;
    }
  }, [detail?.id, detail?.messages.length, lastMessageId]);

  useLayoutEffect(() => {
    resizeComposer();
  }, [detail?.id, reply, resizeComposer]);

  const assignedToMe = Boolean(
    detail?.assignedAdmin?.id && detail.assignedAdmin.id === user?.id,
  );
  const canReply = detail?.status === "HUMAN_ACTIVE" && assignedToMe;
  const customerName = useMemo(
    () =>
      detail?.user?.fullName ||
      detail?.user?.username ||
      detail?.user?.email ||
      detail?.customerIdentifier ||
      "Khách Messenger",
    [detail],
  );
  const assigneeName =
    detail?.assignedAdmin?.fullName || detail?.assignedAdmin?.email;
  const pageSettingForDetail = pages.find(
    (setting) => setting.pageId === detail?.pageId,
  );
  const emptyState = getConversationEmptyState(status, Boolean(query.trim()));

  return (
    <div>
      <AdminPageHeader
        compact
        title="Hỗ trợ khách hàng qua Messenger"
        description="Quản lý hội thoại từ Facebook Messenger, theo dõi AI hỗ trợ và tiếp nhận các trường hợp cần nhân viên xử lý."
        actions={
          <MessengerPageAiControl
            pages={pages}
            busy={busy}
            loading={pageSettingsLoading}
            error={pageSettingsError}
            triggerRef={pageAiTriggerRef}
            onRetry={() => void loadPages()}
            onToggle={(setting) => {
              if (!setting.aiEnabled) return;
              restorePageAiTriggerFocusRef.current = true;
              setConfirm({
                title: setting.paused
                  ? "Bật lại AI trên Trang Facebook này?"
                  : "Tạm dừng AI trên Trang Facebook này?",
                description: setting.paused
                  ? `Trang Facebook ${setting.pageId}. Các tin nhắn mới vẫn được nhận và lưu. Nếu AI đang bật trong cấu hình, AI có thể tự động hỗ trợ khách trở lại.`
                  : `Trang Facebook ${setting.pageId}. Tin nhắn mới vẫn được nhận và lưu, nhưng AI sẽ không tự động trả lời trên Trang này. Nhân viên vẫn có thể nhận xử lý từng cuộc trò chuyện để hỗ trợ trực tiếp.`,
                confirmText: setting.paused ? "Bật lại AI" : "Tạm dừng AI",
                loadingText: "Đang cập nhật...",
                successMessage: setting.paused
                  ? `Đã bỏ tạm dừng AI trên Trang Facebook ${setting.pageId}.`
                  : `Đã tạm dừng AI trên Trang Facebook ${setting.pageId}.`,
                errorMessage:
                  "Không thể cập nhật trạng thái AI trên Trang Facebook. Vui lòng thử lại.",
                run: async () => {
                  await messengerAdminApi.pageSetting(
                    setting.pageId,
                    !setting.paused,
                  );
                  await loadPages();
                },
              });
            }}
          />
        }
      />

      <form
        className="mb-4 flex flex-col gap-3 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          void loadList();
        }}
      >
        <Input
          className="min-w-0 flex-1"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Tìm theo tên, email tài khoản đã liên kết hoặc mã hội thoại"
          aria-label="Tìm hội thoại Messenger"
        />
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as MessengerConversationStatus | "");
            setPage(1);
          }}
          className="neo-input w-full bg-white px-3 sm:w-52 sm:shrink-0"
          aria-label="Lọc theo trạng thái hội thoại"
        >
          <option value="">Tất cả hội thoại</option>
          {MESSENGER_CONVERSATION_STATUSES.map((value) => (
            <option key={value} value={value}>
              {getMessengerConversationStatusLabel(value)}
            </option>
          ))}
        </select>
        <Button type="submit" variant="yellow" className="shrink-0">
          <Search aria-hidden="true" className="h-4 w-4" />
          Tìm kiếm
        </Button>
      </form>

      <div
        className={cn(
          "grid grid-rows-[minmax(0,1fr)] overflow-hidden border-2 border-black bg-white",
          isFullscreen
            ? "fixed inset-0 z-[60] h-dvh max-h-dvh w-screen max-w-none grid-cols-1 shadow-none md:grid-cols-[minmax(18rem,32%)_minmax(0,1fr)]"
            : "h-[min(78dvh,calc(100dvh-17rem))] min-h-[24rem] max-h-[60rem] grid-cols-1 shadow-brutal xl:grid-cols-[minmax(17.5rem,21.25rem)_minmax(0,1fr)]",
        )}
      >
        <section
          className={cn(
            "flex min-h-0 min-w-0 flex-col border-b-2 border-black",
            isFullscreen
              ? "md:border-b-0 md:border-r-2"
              : "xl:border-b-0 xl:border-r-2",
            mobileDetailVisible ? "hidden" : "flex",
            isFullscreen ? "md:flex" : "xl:flex",
          )}
        >
          <div className="min-h-0 flex-1 overflow-y-auto">
            {loading && items.length === 0 ? (
              <p className="p-5 font-bold" role="status">
                Đang tải hội thoại...
              </p>
            ) : null}
            {listError ? (
              <div
                className="m-4 border-2 border-black bg-punch p-4"
                role="alert"
              >
                <p className="font-bold">{listError}</p>
                <Button
                  type="button"
                  variant="secondary"
                  className="mt-3 h-9"
                  onClick={() => void loadList()}
                >
                  <RefreshCw aria-hidden="true" className="h-4 w-4" />
                  Thử tải lại
                </Button>
              </div>
            ) : null}
            {!loading && !listError && items.length === 0 ? (
              <div className="p-5" role="status">
                <p className="font-black">{emptyState.title}</p>
                <p className="mt-2 text-sm font-semibold leading-6 text-muted">
                  {emptyState.description}
                </p>
              </div>
            ) : null}
            {items.map((item) => (
              <ConversationItem
                key={item.id}
                item={item}
                selected={detail?.id === item.id}
                compact={!isFullscreen}
                onClick={() => {
                  setActionMenuOpen(false);
                  setMobileDetailVisible(true);
                  void loadDetail(item.id);
                }}
              />
            ))}
          </div>
          <div
            className={cn(
              "flex shrink-0 items-center justify-between border-t-2 border-black",
              isFullscreen ? "p-3" : "p-2",
            )}
          >
            <Button
              type="button"
              variant="secondary"
              className={isFullscreen ? "h-9" : "h-8 px-2"}
              disabled={page <= 1}
              onClick={() => setPage((value) => value - 1)}
            >
              <ChevronLeft aria-hidden="true" className="h-4 w-4" /> Trước
            </Button>
            <span className="text-xs font-black">
              {page}/{totalPages}
            </span>
            <Button
              type="button"
              variant="secondary"
              className={isFullscreen ? "h-9" : "h-8 px-2"}
              disabled={page >= totalPages}
              onClick={() => setPage((value) => value + 1)}
            >
              Sau <ChevronRight aria-hidden="true" className="h-4 w-4" />
            </Button>
          </div>
        </section>

        <section
          className={cn(
            "min-h-0 min-w-0 flex-col",
            mobileDetailVisible ? "flex" : "hidden",
            isFullscreen ? "md:flex" : "xl:flex",
          )}
        >
          {detailLoading ? (
            <div
              className="grid min-h-0 flex-1 place-items-center p-8 text-center font-bold text-muted"
              role="status"
            >
              Đang tải tin nhắn...
            </div>
          ) : detailError ? (
            <div
              className="grid min-h-0 flex-1 place-items-center p-8 text-center"
              role="alert"
            >
              <div>
                <p className="font-bold">{detailError}</p>
                <p className="mt-2 text-sm font-semibold text-muted">
                  Chọn lại hội thoại trong danh sách để thử tải lần nữa.
                </p>
              </div>
            </div>
          ) : !detail ? (
            <div className="grid min-h-0 flex-1 place-items-center p-8 text-center">
              <div className="max-w-md">
                <p className="font-black">Chọn một hội thoại để bắt đầu</p>
                <p className="mt-2 text-sm font-semibold leading-6 text-muted">
                  Tại đây, bạn có thể xem lịch sử tin nhắn, nhận xử lý và trả
                  lời khách trực tiếp trên Messenger.
                </p>
              </div>
            </div>
          ) : (
            <>
              <header
                className={cn(
                  "shrink-0 border-b-2 border-black bg-paper",
                  isFullscreen ? "p-3 sm:p-4" : "p-3",
                )}
              >
                <div
                  className={cn(
                    "flex flex-wrap items-start justify-between gap-3",
                    !isFullscreen && "xl:flex-nowrap xl:items-center xl:gap-2",
                  )}
                >
                  <div className="flex min-w-0 items-start gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      className={cn(
                        "h-9 shrink-0 px-2",
                        isFullscreen ? "md:hidden" : "xl:hidden",
                      )}
                      aria-label="Quay lại danh sách hội thoại"
                      onClick={() => setMobileDetailVisible(false)}
                    >
                      <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                      <span className="sr-only">Danh sách</span>
                    </Button>
                    <div className="min-w-0">
                      <h2 className="truncate font-black">{customerName}</h2>
                      <p className="text-xs font-bold text-muted">
                        {getMessengerConversationStatusLabel(detail.status)} ·{" "}
                        {detail.linkStatus === "LINKED"
                          ? "Đã liên kết tài khoản CodeMarket"
                          : "Chưa liên kết tài khoản CodeMarket"}
                      </p>
                    </div>
                  </div>
                  <div
                    className={cn(
                      "flex min-w-0 flex-wrap items-center justify-end gap-2",
                      !isFullscreen && "xl:flex-nowrap xl:shrink-0 xl:gap-1.5",
                    )}
                  >
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-9 w-9 shrink-0 p-0"
                      onClick={() => changeFullscreen(!isFullscreen)}
                      aria-label={
                        isFullscreen
                          ? "Thu nhỏ cuộc trò chuyện"
                          : "Phóng to cuộc trò chuyện"
                      }
                      aria-pressed={isFullscreen}
                      title={
                        isFullscreen
                          ? "Thu nhỏ cuộc trò chuyện"
                          : "Phóng to cuộc trò chuyện"
                      }
                    >
                      {isFullscreen ? (
                        <Minimize2
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0"
                        />
                      ) : (
                        <Maximize2
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0"
                        />
                      )}
                    </Button>
                    <ConversationActions
                      detail={detail}
                      assignedToMe={assignedToMe}
                      busy={busy}
                      runAction={runAction}
                      confirm={setConfirm}
                      onMenuOpenChange={setActionMenuOpen}
                    />
                  </div>
                </div>
                {detail.handoffSummary ? (
                  <p className="mt-3 border-2 border-black bg-white p-3 text-sm font-semibold">
                    <strong>Tóm tắt yêu cầu:</strong> {detail.handoffSummary}
                  </p>
                ) : null}
                {detail.assignedAdmin ? (
                  <p className="mt-2 text-xs font-bold">
                    {assignedToMe
                      ? "Bạn đang phụ trách cuộc trò chuyện này."
                      : `Đang do ${assigneeName} xử lý.`}
                  </p>
                ) : null}
                {detail.status === "HUMAN_REQUIRED" && !detail.assignedAdmin ? (
                  <p className="mt-2 text-xs font-bold text-punch">
                    Khách đang chờ nhân viên hỗ trợ. Nhận xử lý để trở thành
                    người phụ trách và trả lời trực tiếp.
                  </p>
                ) : null}
                {detail.status === "AI_ACTIVE" &&
                pageSettingForDetail?.paused ? (
                  <p className="mt-2 border-2 border-black bg-acid p-2 text-xs font-bold">
                    AI đang tạm dừng trên toàn bộ Trang Facebook này. Tin nhắn
                    vẫn được nhận và lưu.
                  </p>
                ) : null}
                {detail.status === "AI_ACTIVE" &&
                pageSettingForDetail?.aiEnabled === false ? (
                  <p className="mt-2 border-2 border-black bg-acid p-2 text-xs font-bold">
                    AI chưa được bật trong cấu hình của Trang Facebook này.
                  </p>
                ) : null}
              </header>
              <div
                ref={messageListRef}
                className="min-h-0 min-w-0 flex-1 space-y-3 overflow-y-auto bg-surface p-3 sm:p-4"
                aria-label="Tin nhắn trong cuộc trò chuyện"
              >
                {detail.nextCursor ? (
                  <div className="text-center">
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-9"
                      disabled={olderLoading}
                      onClick={() => void loadOlder()}
                    >
                      {olderLoading ? "Đang tải tin cũ..." : "Tải tin cũ hơn"}
                    </Button>
                  </div>
                ) : null}
                {detail.messages.map((message) => (
                  <MessageBubble
                    key={message.id}
                    message={message}
                    compact={!isFullscreen}
                  />
                ))}
              </div>
              <form
                className={cn(
                  "shrink-0 border-t-2 border-black bg-white",
                  isFullscreen ? "p-3" : "p-2 sm:p-3",
                )}
                onSubmit={sendReply}
              >
                <Textarea
                  ref={replyInputRef}
                  value={reply}
                  onChange={(event) => setReply(event.target.value)}
                  onInput={resizeComposer}
                  rows={isFullscreen ? 2 : 1}
                  maxLength={2000}
                  disabled={!canReply || busy}
                  placeholder={
                    canReply
                      ? "Nhập tin nhắn gửi trực tiếp cho khách..."
                      : detail.status === "HUMAN_REQUIRED"
                        ? "Nhận xử lý cuộc trò chuyện trước khi trả lời"
                        : "Bạn chưa thể trả lời cuộc trò chuyện này"
                  }
                  className={cn(
                    isFullscreen
                      ? "min-h-20 max-h-36 resize-y overflow-y-auto"
                      : "max-h-32 resize-none overflow-y-auto py-2",
                  )}
                  aria-label="Tin nhắn gửi cho khách qua Messenger"
                />
                <div
                  className={cn(
                    "mt-2 flex flex-wrap items-center justify-between",
                    isFullscreen ? "gap-3" : "gap-2",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p
                      className={cn(
                        "text-xs font-semibold text-muted",
                        isFullscreen ? "leading-5" : "leading-4",
                        !isFullscreen && "hidden",
                      )}
                    >
                      {canReply
                        ? "Tin nhắn sẽ được gửi trực tiếp tới khách trên Facebook Messenger."
                        : detail.status === "HUMAN_REQUIRED"
                          ? "Nhận xử lý để trở thành người phụ trách. AI đã ngừng tự động trả lời khi cuộc trò chuyện được chuyển cho nhân viên."
                          : detail.status === "HUMAN_ACTIVE" &&
                              detail.assignedAdmin
                            ? `Cuộc trò chuyện đang do ${assigneeName} xử lý. Bạn chưa thể gửi tin nhắn.`
                            : detail.status === "AI_ACTIVE"
                              ? "AI đang hỗ trợ. Tiếp quản cuộc trò chuyện nếu bạn muốn trực tiếp trả lời khách."
                              : detail.status === "PAUSED"
                                ? "AI đang tạm dừng. Tiếp quản để nhân viên tiếp tục trả lời, hoặc bật lại AI."
                                : detail.status === "CLOSED"
                                  ? "Phiên hỗ trợ đã kết thúc. Tin nhắn mới của khách có thể mở lại hội thoại."
                                  : "Chỉ người đang phụ trách mới có thể gửi tin nhắn."}
                    </p>
                    {!isFullscreen ? (
                      <p className="text-xs font-semibold leading-4 text-muted">
                        {getReplyGuidance(detail.status, canReply)}
                      </p>
                    ) : null}
                    <span className="text-xs font-bold text-muted">
                      {reply.length}/2000
                    </span>
                  </div>
                  <Button
                    type="submit"
                    variant="yellow"
                    disabled={!canReply || busy || !reply.trim()}
                    aria-label="Gửi tin nhắn cho khách qua Messenger"
                  >
                    {sendingReply ? (
                      <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send aria-hidden="true" className="h-4 w-4" />
                    )}
                    {sendingReply ? "Đang gửi..." : "Gửi"}
                  </Button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.title ?? "Xác nhận"}
        description={confirm?.description ?? ""}
        confirmText={confirm?.confirmText ?? "Xác nhận"}
        loadingText={confirm?.loadingText ?? "Đang cập nhật..."}
        variant={confirm?.variant}
        loading={busy}
        zIndex={isFullscreen ? 70 : undefined}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm) void runAction(confirm.run, confirm);
        }}
      />
      <Toast
        message={toast.message}
        type={toast.type}
        zIndex={isFullscreen ? 70 : undefined}
      />
    </div>
  );
}

function ConversationItem({
  item,
  selected,
  compact = false,
  onClick,
}: {
  item: MessengerConversation;
  selected: boolean;
  compact?: boolean;
  onClick: () => void;
}) {
  const name =
    item.user?.fullName ||
    item.user?.username ||
    item.user?.email ||
    item.customerIdentifier;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "block w-full border-b-2 border-black text-left transition hover:bg-acid/30",
        compact ? "p-3" : "p-4",
        selected && "bg-acid",
      )}
      aria-label={`Hội thoại với ${name}, ${getMessengerConversationStatusLabel(item.status)}`}
    >
      <div className="flex min-w-0 items-start justify-between gap-2">
        <strong className="min-w-0 flex-1 truncate">{name}</strong>
        <span
          className={cn(
            "shrink-0 text-[10px] font-black",
            compact && "max-w-20 truncate",
          )}
        >
          {formatTime(item.lastMessageAt)}
        </span>
      </div>
      {item.unreadCount ? (
        <span
          className="mt-1 inline-flex max-w-full border-2 border-black bg-punch px-1.5 py-0.5 text-[10px] font-black uppercase leading-tight"
          aria-label="Khách đang chờ nhân viên hỗ trợ"
        >
          Chờ hỗ trợ
        </span>
      ) : null}
      <p className="mt-1 text-xs font-black uppercase">
        {getMessengerConversationStatusLabel(item.status)}
      </p>
      {item.handoffReason ? (
        <p className="text-xs font-bold text-punch">
          {getMessengerHandoffReasonLabel(item.handoffReason)}
        </p>
      ) : null}
      <p className="mt-2 truncate text-sm font-semibold text-muted">
        {item.lastMessage?.text || "Chưa có nội dung"}
      </p>
    </button>
  );
}

function MessageBubble({
  message,
  compact = false,
}: {
  message: MessengerConversationDetail["messages"][number];
  compact?: boolean;
}) {
  const customer = message.senderType === "CUSTOMER";
  const label = getMessengerMessageSenderLabel(message.senderType);
  return (
    <div className={cn("flex", customer ? "justify-start" : "justify-end")}>
      <div
        className={cn(
          "border-2 border-black p-3 shadow-brutal-sm",
          compact ? "max-w-[75%] xl:max-w-[48rem]" : "max-w-[85%]",
          customer
            ? "bg-white"
            : message.senderType === "ADMIN"
              ? "bg-acid"
              : "bg-paper",
        )}
      >
        <p className="mb-1 text-[10px] font-black uppercase">{label}</p>
        <p className="whitespace-pre-wrap break-words text-sm font-semibold">
          {message.text || "Tin nhắn không có nội dung văn bản"}
        </p>
        <p className="mt-2 text-right text-[10px] font-bold text-muted">
          {formatTime(message.createdAt)}
          {message.direction === "OUTBOUND"
            ? ` · ${getMessengerDeliveryStatusLabel(message.deliveryStatus)}`
            : ""}
        </p>
      </div>
    </div>
  );
}

function ConversationActions({
  detail,
  assignedToMe,
  busy,
  runAction,
  confirm,
  onMenuOpenChange,
}: {
  detail: MessengerConversationDetail;
  assignedToMe: boolean;
  busy: boolean;
  runAction: (
    run: () => Promise<unknown>,
    feedback: ActionFeedback,
  ) => Promise<void>;
  confirm: (value: ConfirmAction) => void;
  onMenuOpenChange: (open: boolean) => void;
}) {
  const id = detail.id;
  const closeSupport = () =>
    confirm({
      title: "Kết thúc phiên hỗ trợ?",
      description:
        "Phiên hỗ trợ sẽ kết thúc. Nếu khách nhắn tin mới, hệ thống sẽ mở lại cuộc trò chuyện ở chế độ AI; AI chỉ phản hồi nếu đang được bật trên Trang Facebook.",
      confirmText: "Kết thúc hỗ trợ",
      loadingText: "Đang kết thúc...",
      variant: "danger",
      successMessage: "Đã kết thúc phiên hỗ trợ.",
      errorMessage: "Không thể kết thúc phiên hỗ trợ. Vui lòng thử lại.",
      run: () => messengerAdminApi.close(id),
    });
  const overflowItems: ActionMenuItem[] =
    detail.status !== "CLOSED"
      ? [
          {
            key: "close-support",
            label: "Kết thúc hỗ trợ",
            destructive: true,
            disabled: busy,
            onSelect: closeSupport,
          },
        ]
      : [];

  return (
    <div className="flex flex-wrap items-center gap-2 xl:flex-nowrap xl:gap-1">
      <div className="flex flex-wrap gap-2 xl:flex-nowrap xl:gap-1 [&>button]:whitespace-nowrap xl:[&>button]:px-2 xl:[&>button]:text-xs">
      {detail.status === "HUMAN_REQUIRED" && !detail.assignedAdmin ? (
        <Button
          type="button"
          variant="yellow"
          className="h-auto min-h-9 whitespace-normal py-1.5"
          disabled={busy}
          onClick={() =>
            void runAction(() => messengerAdminApi.claim(id), {
              successMessage:
                "Bạn đã nhận xử lý cuộc trò chuyện và có thể trả lời khách.",
              errorMessage:
                "Không thể nhận xử lý cuộc trò chuyện. Có thể nhân viên khác vừa tiếp nhận; hãy tải lại hội thoại.",
            })
          }
          aria-label="Nhận xử lý cuộc trò chuyện"
        >
          <UserRound aria-hidden="true" className="h-4 w-4" /> Nhận xử lý
        </Button>
      ) : null}
      {["AI_ACTIVE", "PAUSED"].includes(detail.status) ? (
        <Button
          type="button"
          variant="yellow"
          className="h-auto min-h-9 whitespace-normal py-1.5"
          disabled={busy}
          onClick={() => {
            const takingFromAi = detail.status === "AI_ACTIVE";
            confirm({
              title: takingFromAi
                ? "Tiếp quản cuộc trò chuyện từ AI?"
                : "Nhận xử lý cuộc trò chuyện đang tạm dừng?",
              description: takingFromAi
                ? "Bạn sẽ trở thành người phụ trách và có thể nhắn trực tiếp cho khách trên Messenger. Sau khi tiếp quản, AI sẽ ngừng tự động trả lời cho đến khi bạn trả cuộc trò chuyện lại cho AI."
                : "Bạn sẽ trở thành người phụ trách và có thể nhắn trực tiếp cho khách trên Messenger. AI vẫn sẽ tạm dừng trong khi bạn xử lý.",
              confirmText: takingFromAi ? "Tiếp quản" : "Nhận xử lý",
              loadingText: "Đang nhận xử lý...",
              successMessage: "Bạn đã nhận xử lý cuộc trò chuyện.",
              errorMessage:
                "Không thể nhận xử lý cuộc trò chuyện. Có thể trạng thái vừa thay đổi; hãy tải lại hội thoại.",
              run: () => messengerAdminApi.takeOver(id),
            });
          }}
          aria-label={
            detail.status === "AI_ACTIVE"
              ? "Tiếp quản cuộc trò chuyện từ AI"
              : "Nhận xử lý cuộc trò chuyện đang tạm dừng"
          }
        >
          <UserRound aria-hidden="true" className="h-4 w-4" />
          {detail.status === "AI_ACTIVE" ? "Tiếp quản từ AI" : "Nhận xử lý"}
        </Button>
      ) : null}
      {detail.status === "HUMAN_ACTIVE" && assignedToMe ? (
        <Button
          type="button"
          variant="secondary"
          className="h-auto min-h-9 whitespace-normal py-1.5"
          disabled={busy}
          onClick={() =>
            confirm({
              title: "Trả cuộc trò chuyện lại cho AI?",
              description:
                "Bạn sẽ kết thúc phần hỗ trợ trực tiếp. AI có thể tiếp tục tự động trả lời khi khách gửi tin nhắn mới; tin nhắn cũ sẽ không được xử lý lại.",
              confirmText: "Trả lại cho AI",
              loadingText: "Đang trả lại cho AI...",
              successMessage: "Đã trả cuộc trò chuyện lại cho AI.",
              errorMessage:
                "Không thể trả cuộc trò chuyện lại cho AI. Vui lòng thử lại.",
              run: () => messengerAdminApi.returnToAi(id),
            })
          }
          aria-label="Trả cuộc trò chuyện lại cho AI"
        >
          <Bot aria-hidden="true" className="h-4 w-4" /> Trả lại cho AI
        </Button>
      ) : null}
      {detail.status === "PAUSED" ? (
        <Button
          type="button"
          variant="secondary"
          className="h-auto min-h-9 whitespace-normal py-1.5"
          disabled={busy}
          onClick={() =>
            confirm({
              title: "Bật lại AI cho cuộc trò chuyện?",
              description:
                "Cuộc trò chuyện sẽ trở về chế độ AI. Nếu AI đang được bật trên Trang Facebook này, AI có thể tự động hỗ trợ khi khách gửi tin nhắn mới.",
              confirmText: "Bật lại AI",
              loadingText: "Đang bật lại AI...",
              successMessage: "Đã bật lại chế độ AI cho cuộc trò chuyện.",
              errorMessage:
                "Không thể bật lại AI cho cuộc trò chuyện. Vui lòng thử lại.",
              run: () => messengerAdminApi.resume(id),
            })
          }
          aria-label="Bật lại AI cho cuộc trò chuyện"
        >
          <Play aria-hidden="true" className="h-4 w-4" /> Bật lại AI
        </Button>
      ) : detail.status !== "CLOSED" ? (
        <Button
          type="button"
          variant="secondary"
          className="h-auto min-h-9 whitespace-normal py-1.5"
          disabled={busy}
          onClick={() =>
            confirm({
              title: "Tạm dừng tự động trả lời?",
              description:
                "Tin nhắn mới vẫn được nhận và lưu, nhưng AI sẽ không tự động trả lời cuộc trò chuyện này. Muốn tiếp tục hỗ trợ thủ công, hãy nhận xử lý cuộc trò chuyện.",
              confirmText: "Tạm dừng AI",
              loadingText: "Đang tạm dừng AI...",
              successMessage:
                "Đã tạm dừng tự động trả lời cho cuộc trò chuyện này.",
              errorMessage:
                "Không thể tạm dừng AI cho cuộc trò chuyện này. Vui lòng thử lại.",
              run: () => messengerAdminApi.pause(id),
            })
          }
          aria-label="Tạm dừng tự động trả lời bằng AI"
        >
          <Pause aria-hidden="true" className="h-4 w-4" /> Tạm dừng AI
        </Button>
      ) : null}
      </div>
      <ActionMenu
        label="Thêm thao tác"
        items={overflowItems}
        disabled={busy}
        size="compact"
        onOpenChange={onMenuOpenChange}
      />
    </div>
  );
}

function getReplyGuidance(
  status: MessengerConversationStatus,
  canReply: boolean,
) {
  if (canReply) return "Tin nhắn sẽ gửi trực tiếp đến khách.";

  switch (status) {
    case "HUMAN_REQUIRED":
      return "Nhận xử lý hội thoại để có thể trả lời khách.";
    case "HUMAN_ACTIVE":
      return "Chỉ người phụ trách hiện tại mới có thể gửi tin nhắn.";
    case "AI_ACTIVE":
      return "Tiếp quản hội thoại nếu bạn muốn trả lời trực tiếp.";
    case "PAUSED":
      return "Nhận xử lý để trả lời hoặc bật lại AI.";
    case "CLOSED":
      return "Tin nhắn mới của khách có thể mở lại hội thoại.";
  }
}

function getConversationEmptyState(
  status: MessengerConversationStatus | "",
  hasQuery: boolean,
) {
  if (hasQuery) {
    return {
      title: "Không tìm thấy hội thoại phù hợp với từ khóa.",
      description:
        "Thử tên hoặc email tài khoản đã liên kết, mã hội thoại khác, hoặc đổi bộ lọc trạng thái.",
    };
  }

  switch (status) {
    case "HUMAN_REQUIRED":
      return {
        title: "Hiện chưa có khách nào chờ nhân viên hỗ trợ.",
        description:
          "Khi khách yêu cầu gặp nhân viên hoặc AI cần hỗ trợ thêm, cuộc trò chuyện sẽ xuất hiện tại đây.",
      };
    case "HUMAN_ACTIVE":
      return {
        title: "Chưa có cuộc trò chuyện nào đang được nhân viên xử lý.",
        description:
          "Các cuộc trò chuyện đã được nhân viên nhận xử lý sẽ xuất hiện tại đây.",
      };
    case "AI_ACTIVE":
      return {
        title: "Chưa có cuộc trò chuyện nào đang ở chế độ AI hỗ trợ.",
        description:
          "Các cuộc trò chuyện AI đang phụ trách sẽ xuất hiện tại đây.",
      };
    case "PAUSED":
      return {
        title: "Không có cuộc trò chuyện nào đang tạm dừng AI.",
        description:
          "Bạn có thể chọn bộ lọc khác để xem các cuộc trò chuyện đang hoạt động.",
      };
    case "CLOSED":
      return {
        title: "Chưa có phiên hỗ trợ nào kết thúc.",
        description:
          "Các phiên đã kết thúc sẽ xuất hiện tại đây; khách nhắn tin mới có thể mở lại cuộc trò chuyện.",
      };
    default:
      return {
        title: "Chưa có cuộc trò chuyện Messenger nào.",
        description:
          "Khi khách nhắn tin tới Trang Facebook, cuộc trò chuyện sẽ xuất hiện tại đây. Các trường hợp cần nhân viên được đánh dấu chờ hỗ trợ.",
      };
  }
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}
