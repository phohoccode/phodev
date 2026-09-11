"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bot,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Send,
  UserRound,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Toast } from "@/components/ui/toast";
import { messengerAdminApi } from "@/lib/messenger-admin";
import { cn } from "@/lib/utils";
import type {
  MessengerConversation,
  MessengerConversationDetail,
  MessengerConversationStatus,
  MessengerPageSetting,
} from "@/types/messenger-admin";

const statusLabels: Record<MessengerConversationStatus, string> = {
  AI_ACTIVE: "AI đang xử lý",
  HUMAN_REQUIRED: "Cần hỗ trợ",
  HUMAN_ACTIVE: "Admin đang xử lý",
  PAUSED: "Đã tạm dừng",
  CLOSED: "Đã đóng",
};

const reasonLabels: Record<string, string> = {
  CUSTOMER_REQUEST: "Khách yêu cầu",
  PAYMENT_ISSUE: "Thanh toán",
  REFUND_ISSUE: "Hoàn tiền",
  DISPUTE: "Tranh chấp",
  ACCOUNT_ISSUE: "Tài khoản",
  PRODUCT_ISSUE: "Sản phẩm",
  AI_UNCERTAIN: "AI cần hỗ trợ",
  ABUSE_OR_ESCALATION: "Khiếu nại nghiêm trọng",
  OTHER: "Khác",
};

type ConfirmAction = {
  title: string;
  description: string;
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
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  }>({ message: "", type: "success" });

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
      if (!silent) setLoading(true);
      try {
        const result = await messengerAdminApi.conversations({
          status,
          q: query.trim() || undefined,
          page,
          limit: 20,
        });
        setItems(result.items);
        setTotalPages(result.totalPages);
        if (detail) {
          const refreshed = result.items.find((item) => item.id === detail.id);
          if (refreshed)
            setDetail((current) =>
              current ? { ...current, ...refreshed } : current,
            );
        }
      } catch (error) {
        notify(
          error instanceof Error ? error.message : "Không thể tải hội thoại.",
          "error",
        );
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [detail?.id, notify, page, query, status],
  );

  const loadDetail = useCallback(
    async (id: string, silent = false) => {
      try {
        const result = await messengerAdminApi.conversation(id);
        setDetail(result);
      } catch (error) {
        if (!silent)
          notify(
            error instanceof Error ? error.message : "Không thể tải tin nhắn.",
            "error",
          );
      }
    },
    [notify],
  );

  const loadPages = useCallback(async () => {
    try {
      setPages(await messengerAdminApi.pages());
    } catch {
      // Conversation operations remain usable when page settings cannot load.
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

  async function runAction(run: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await run();
      notify(success);
      await Promise.all([
        loadList(true),
        detail?.id ? loadDetail(detail.id, true) : Promise.resolve(),
      ]);
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Không thể thực hiện thao tác.",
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
    try {
      await messengerAdminApi.reply(detail.id, text, crypto.randomUUID());
      setReply("");
      await loadDetail(detail.id, true);
      await loadList(true);
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Gửi tin nhắn thất bại.",
        "error",
      );
      await loadDetail(detail.id, true);
    } finally {
      setBusy(false);
    }
  }

  async function loadOlder() {
    if (!detail?.nextCursor) return;
    const older = await messengerAdminApi.conversation(
      detail.id,
      detail.nextCursor,
    );
    setDetail((current) =>
      current
        ? {
            ...current,
            messages: [...older.messages, ...current.messages],
            nextCursor: older.nextCursor,
          }
        : current,
    );
  }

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

  return (
    <div>
      <AdminPageHeader
        title="Hỗ trợ Messenger"
        description="Tiếp nhận hội thoại cần người hỗ trợ; AI luôn im lặng khi admin đang xử lý."
        actions={
          <PageControls
            pages={pages}
            busy={busy}
            onToggle={(setting) =>
              setConfirm({
                title: setting.paused
                  ? "Tiếp tục AI cho Page?"
                  : "Tạm dừng AI cho Page?",
                description: setting.paused
                  ? "Các hội thoại AI_ACTIVE sẽ có thể tự động phản hồi trở lại."
                  : "Webhook vẫn nhận và lưu tin nhắn; admin vẫn có thể trả lời thủ công.",
                run: async () => {
                  await messengerAdminApi.pageSetting(
                    setting.pageId,
                    !setting.paused,
                  );
                  await loadPages();
                },
              })
            }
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
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Tìm ID, tên hoặc email tài khoản đã liên kết"
        />
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as MessengerConversationStatus | "");
            setPage(1);
          }}
          className="neo-input bg-white px-3"
        >
          <option value="">Tất cả trạng thái</option>
          {Object.entries(statusLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <Button type="submit" variant="yellow">
          Tìm
        </Button>
      </form>

      <div className="grid min-h-[620px] overflow-hidden border-2 border-black bg-white shadow-brutal lg:grid-cols-[360px_minmax(0,1fr)]">
        <section className="border-b-2 border-black lg:border-b-0 lg:border-r-2">
          <div className="max-h-[620px] overflow-y-auto">
            {loading && items.length === 0 ? (
              <p className="p-5 font-black uppercase">Đang tải...</p>
            ) : null}
            {!loading && items.length === 0 ? (
              <p className="p-5 font-bold text-muted">
                Không có hội thoại phù hợp.
              </p>
            ) : null}
            {items.map((item) => (
              <ConversationItem
                key={item.id}
                item={item}
                selected={detail?.id === item.id}
                onClick={() => void loadDetail(item.id)}
              />
            ))}
          </div>
          <div className="flex items-center justify-between border-t-2 border-black p-3">
            <Button
              type="button"
              variant="secondary"
              className="h-9"
              disabled={page <= 1}
              onClick={() => setPage((value) => value - 1)}
            >
              <ChevronLeft className="h-4 w-4" /> Trước
            </Button>
            <span className="text-xs font-black">
              {page}/{totalPages}
            </span>
            <Button
              type="button"
              variant="secondary"
              className="h-9"
              disabled={page >= totalPages}
              onClick={() => setPage((value) => value + 1)}
            >
              Sau <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </section>

        <section className="flex min-w-0 flex-col">
          {!detail ? (
            <div className="grid flex-1 place-items-center p-8 text-center font-bold text-muted">
              Chọn một hội thoại để xem chi tiết.
            </div>
          ) : (
            <>
              <header className="border-b-2 border-black bg-paper p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-black">{customerName}</h2>
                    <p className="text-xs font-bold text-muted">
                      {statusLabels[detail.status]} ·{" "}
                      {detail.linkStatus === "LINKED"
                        ? "Đã liên kết"
                        : "Chưa liên kết"}
                    </p>
                  </div>
                  <ConversationActions
                    detail={detail}
                    assignedToMe={assignedToMe}
                    busy={busy}
                    runAction={runAction}
                    confirm={setConfirm}
                  />
                </div>
                {detail.handoffSummary ? (
                  <p className="mt-3 border-2 border-black bg-white p-3 text-sm font-semibold">
                    <strong>Tóm tắt:</strong> {detail.handoffSummary}
                  </p>
                ) : null}
                {detail.assignedAdmin ? (
                  <p className="mt-2 text-xs font-bold">
                    Phụ trách:{" "}
                    {detail.assignedAdmin.fullName ||
                      detail.assignedAdmin.email}
                  </p>
                ) : null}
              </header>
              <div className="flex-1 space-y-3 overflow-y-auto bg-surface p-4">
                {detail.nextCursor ? (
                  <div className="text-center">
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-9"
                      onClick={() => void loadOlder()}
                    >
                      Tải tin cũ hơn
                    </Button>
                  </div>
                ) : null}
                {detail.messages.map((message) => (
                  <MessageBubble key={message.id} message={message} />
                ))}
              </div>
              <form
                className="border-t-2 border-black bg-white p-3"
                onSubmit={sendReply}
              >
                <Textarea
                  value={reply}
                  onChange={(event) => setReply(event.target.value)}
                  maxLength={2000}
                  disabled={!canReply || busy}
                  placeholder={
                    canReply
                      ? "Nhập phản hồi gửi trực tiếp qua Messenger..."
                      : detail.status === "HUMAN_REQUIRED"
                        ? "Claim hội thoại trước khi trả lời"
                        : "Chỉ admin phụ trách mới có thể trả lời"
                  }
                  className="min-h-20"
                />
                <div className="mt-2 flex items-center justify-between gap-3">
                  <span className="text-xs font-bold text-muted">
                    {reply.length}/2000
                  </span>
                  <Button
                    type="submit"
                    variant="yellow"
                    disabled={!canReply || busy || !reply.trim()}
                  >
                    <Send className="h-4 w-4" /> Gửi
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
        loading={busy}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm) void runAction(confirm.run, "Đã cập nhật.");
        }}
      />
      <Toast message={toast.message} type={toast.type} />
    </div>
  );
}

function ConversationItem({
  item,
  selected,
  onClick,
}: {
  item: MessengerConversation;
  selected: boolean;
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
        "block w-full border-b-2 border-black p-4 text-left transition hover:bg-acid/30",
        selected && "bg-acid",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <strong className="truncate">{name}</strong>
        <span className="shrink-0 text-[10px] font-black">
          {formatTime(item.lastMessageAt)}
        </span>
      </div>
      {item.unreadCount ? (
        <span
          className="mt-1 inline-flex min-w-5 justify-center border-2 border-black bg-punch px-1 text-[10px] font-black"
          aria-label={`${item.unreadCount} hội thoại cần xử lý`}
        >
          {item.unreadCount}
        </span>
      ) : null}
      <p className="mt-1 text-xs font-black uppercase">
        {statusLabels[item.status]}
      </p>
      {item.handoffReason ? (
        <p className="text-xs font-bold text-punch">
          {reasonLabels[item.handoffReason]}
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
}: {
  message: MessengerConversationDetail["messages"][number];
}) {
  const customer = message.senderType === "CUSTOMER";
  const label = customer
    ? "Khách"
    : message.senderType === "AI"
      ? "AI"
      : message.senderType === "ADMIN"
        ? "Admin"
        : "Hệ thống";
  return (
    <div className={cn("flex", customer ? "justify-start" : "justify-end")}>
      <div
        className={cn(
          "max-w-[85%] border-2 border-black p-3 shadow-brutal-sm",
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
            ? ` · ${message.deliveryStatus}`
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
}: {
  detail: MessengerConversationDetail;
  assignedToMe: boolean;
  busy: boolean;
  runAction: (run: () => Promise<unknown>, success: string) => Promise<void>;
  confirm: (value: ConfirmAction) => void;
}) {
  const id = detail.id;
  return (
    <div className="flex flex-wrap gap-2">
      {detail.status === "HUMAN_REQUIRED" && !detail.assignedAdmin ? (
        <Button
          type="button"
          variant="yellow"
          className="h-9"
          disabled={busy}
          onClick={() =>
            void runAction(
              () => messengerAdminApi.claim(id),
              "Đã nhận hội thoại.",
            )
          }
        >
          <UserRound className="h-4 w-4" /> Claim
        </Button>
      ) : null}
      {["AI_ACTIVE", "PAUSED"].includes(detail.status) ? (
        <Button
          type="button"
          variant="yellow"
          className="h-9"
          disabled={busy}
          onClick={() =>
            void runAction(
              () => messengerAdminApi.takeOver(id),
              "Đã tiếp quản hội thoại.",
            )
          }
        >
          <UserRound className="h-4 w-4" /> Tiếp quản
        </Button>
      ) : null}
      {detail.status === "HUMAN_ACTIVE" && assignedToMe ? (
        <Button
          type="button"
          variant="secondary"
          className="h-9"
          disabled={busy}
          onClick={() =>
            confirm({
              title: "Trả hội thoại về AI?",
              description:
                "AI chỉ phản hồi khi khách gửi tin nhắn tiếp theo; tin cũ không được xử lý lại.",
              run: () => messengerAdminApi.returnToAi(id),
            })
          }
        >
          <Bot className="h-4 w-4" /> Trả về AI
        </Button>
      ) : null}
      {detail.status === "PAUSED" ? (
        <Button
          type="button"
          variant="secondary"
          className="h-9"
          disabled={busy}
          onClick={() =>
            void runAction(
              () => messengerAdminApi.resume(id),
              "Đã tiếp tục AI.",
            )
          }
        >
          <Play className="h-4 w-4" /> Tiếp tục
        </Button>
      ) : detail.status !== "CLOSED" ? (
        <Button
          type="button"
          variant="secondary"
          className="h-9"
          disabled={busy}
          onClick={() =>
            confirm({
              title: "Tạm dừng hội thoại?",
              description:
                "Tin nhắn mới vẫn được lưu nhưng AI không tự động phản hồi.",
              run: () => messengerAdminApi.pause(id),
            })
          }
        >
          <Pause className="h-4 w-4" /> Tạm dừng
        </Button>
      ) : null}
      {detail.status !== "CLOSED" ? (
        <Button
          type="button"
          variant="pink"
          className="h-9"
          disabled={busy}
          onClick={() =>
            confirm({
              title: "Đóng hội thoại?",
              description:
                "Tin nhắn mới của khách sẽ mở lại hội thoại ở chế độ AI_ACTIVE.",
              run: () => messengerAdminApi.close(id),
            })
          }
        >
          Đóng
        </Button>
      ) : null}
    </div>
  );
}

function PageControls({
  pages,
  busy,
  onToggle,
}: {
  pages: MessengerPageSetting[];
  busy: boolean;
  onToggle: (page: MessengerPageSetting) => void;
}) {
  if (!pages.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {pages.map((page) => (
        <Button
          key={page.pageId}
          type="button"
          variant={page.paused ? "yellow" : "secondary"}
          className="h-10"
          disabled={busy}
          onClick={() => onToggle(page)}
        >
          {page.paused ? (
            <Play className="h-4 w-4" />
          ) : (
            <Pause className="h-4 w-4" />
          )}
          {page.paused ? "Tiếp tục Page" : "Dừng AI Page"}
        </Button>
      ))}
    </div>
  );
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}
