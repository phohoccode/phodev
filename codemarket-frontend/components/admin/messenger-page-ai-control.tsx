"use client";

import { useId, useState, type Ref } from "react";
import {
  Bot,
  ChevronDown,
  Pause,
  Play,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { MessengerPageSetting } from "@/types/messenger-admin";

type MessengerPageAiControlProps = {
  pages: MessengerPageSetting[];
  busy: boolean;
  loading: boolean;
  error: boolean;
  triggerRef: Ref<HTMLButtonElement>;
  onRetry: () => void;
  onToggle: (page: MessengerPageSetting) => void;
};

type PageAiStatus = "active" | "paused" | "disabled";
type SummaryTone = PageAiStatus | "mixed";

export function MessengerPageAiControl({
  pages,
  busy,
  loading,
  error,
  triggerRef,
  onRetry,
  onToggle,
}: MessengerPageAiControlProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const descriptionId = useId();
  const aggregate = getAggregateStatus(pages);

  return (
    <>
      <div className="flex min-w-0 flex-wrap items-center gap-2 xl:justify-end">
        {loading ? (
          <Badge role="status" aria-busy="true" className="bg-paper">
            <span
              aria-hidden="true"
              className="mr-2 h-2 w-2 animate-pulse rounded-full bg-black"
            />
            Đang tải trạng thái trả lời tự động...
          </Badge>
        ) : error ? (
          <Badge role="alert" className="bg-punch">
            Không thể tải trạng thái trả lời tự động
          </Badge>
        ) : (
          <Badge
            role="status"
            className={getStatusToneClass(aggregate.tone)}
          >
            <Bot aria-hidden="true" className="mr-1.5 h-4 w-4 shrink-0" />
            {aggregate.label}
          </Badge>
        )}

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {error ? (
            <Button
              type="button"
              variant="secondary"
              className="h-9 px-2.5"
              onClick={onRetry}
              aria-label="Thử tải lại trạng thái trả lời tự động trên Messenger"
            >
              <RefreshCw aria-hidden="true" className="h-4 w-4" />
              Thử lại
            </Button>
          ) : null}
          <Button
            ref={triggerRef}
            type="button"
            variant="secondary"
            className="h-9 px-2.5"
            onClick={() => setSettingsOpen(true)}
            aria-label="Cài đặt trả lời tự động trên Messenger"
            aria-haspopup="dialog"
            aria-expanded={settingsOpen}
          >
            <SlidersHorizontal
              aria-hidden="true"
              className="h-4 w-4 shrink-0"
            />
            Cài đặt trả lời tự động
            <ChevronDown
              aria-hidden="true"
              className="h-4 w-4 shrink-0"
            />
          </Button>
        </div>
      </div>

      <Dialog
        open={settingsOpen}
        title="Cài đặt trả lời tự động"
        size="lg"
        closeOnBackdrop
        closeOnEscape
        hideFooter
        bodyClassName="py-4 sm:py-5"
        descriptionId={descriptionId}
        onClose={() => setSettingsOpen(false)}
      >
        <p
          id={descriptionId}
          className="mb-4 text-sm font-semibold leading-5 text-muted"
        >
          Thay đổi tại đây áp dụng cho toàn bộ hội thoại thuộc từng Trang
          Facebook.
        </p>

        {loading ? (
          <div
            className="grid gap-3"
            role="status"
            aria-busy="true"
            aria-label="Đang tải cài đặt trả lời tự động trên Messenger"
          >
            <div aria-hidden="true" className="h-5 w-52 animate-pulse bg-surface" />
            <div aria-hidden="true" className="h-12 animate-pulse bg-surface" />
            <div aria-hidden="true" className="h-12 animate-pulse bg-surface" />
          </div>
        ) : error ? (
          <div
            className="grid gap-3 border-2 border-black bg-paper p-4"
            role="alert"
          >
            <p className="text-sm font-bold">
              Không thể tải cài đặt trả lời tự động cho các Trang Facebook.
            </p>
            <Button type="button" variant="secondary" onClick={onRetry}>
              <RefreshCw aria-hidden="true" className="h-4 w-4" />
              Thử tải lại
            </Button>
          </div>
        ) : pages.length === 0 ? (
          <div className="border-2 border-black bg-paper p-4" role="status">
            <p className="font-bold">
              Chưa có Trang Facebook nào được cấu hình Messenger.
            </p>
          </div>
        ) : (
          <div className="divide-y-2 divide-black" role="list">
            {pages.map((page) => (
              <MessengerPageAiRow
                key={page.pageId}
                page={page}
                busy={busy}
                onToggle={() => {
                  setSettingsOpen(false);
                  onToggle(page);
                }}
              />
            ))}
          </div>
        )}
      </Dialog>
    </>
  );
}

function MessengerPageAiRow({
  page,
  busy,
  onToggle,
}: {
  page: MessengerPageSetting;
  busy: boolean;
  onToggle: () => void;
}) {
  const status = getPageStatus(page);
  const statusCopy = getPageStatusCopy(page, status);
  const canTogglePause = page.aiEnabled;

  return (
    <article
      role="listitem"
      aria-label={`Trạng thái trả lời tự động trên Trang Facebook ${page.pageId}`}
      className="grid min-w-0 gap-3 py-4 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
    >
      <div className="min-w-0">
        <p className="text-xs font-bold uppercase tracking-wide text-muted">
          Trang Facebook
        </p>
        <p className="mt-1 min-w-0 break-all font-black">{page.pageId}</p>
        <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2">
          <Badge
            role="status"
            className={getStatusToneClass(status)}
          >
            <Bot aria-hidden="true" className="mr-1.5 h-4 w-4 shrink-0" />
            {statusCopy.label}
          </Badge>
          <p className="min-w-0 text-sm font-semibold leading-5 text-muted">
            {statusCopy.description}
          </p>
        </div>
      </div>

      {canTogglePause ? (
        <Button
          type="button"
          variant={page.paused ? "yellow" : "secondary"}
          className="h-10 w-full whitespace-normal sm:w-auto"
          disabled={busy}
          onClick={onToggle}
          aria-label={`${page.paused ? "Bật lại" : "Tạm dừng"} trả lời tự động trên Trang Facebook ${page.pageId}`}
        >
          {page.paused ? (
            <Play aria-hidden="true" className="h-4 w-4 shrink-0" />
          ) : (
            <Pause aria-hidden="true" className="h-4 w-4 shrink-0" />
          )}
          {page.paused ? "Bật lại trả lời tự động" : "Tạm dừng trả lời tự động"}
        </Button>
      ) : (
        <p
          className="text-xs font-bold leading-5 text-muted sm:max-w-44 sm:text-right"
          role="status"
        >
          Cần bật trả lời tự động trong cài đặt Trang trước khi có thể tạm dừng.
        </p>
      )}
    </article>
  );
}

function getPageStatus(page: MessengerPageSetting): PageAiStatus {
  if (page.paused) return "paused";
  return page.aiEnabled ? "active" : "disabled";
}

function getPageStatusCopy(
  page: MessengerPageSetting,
  status: PageAiStatus,
) {
  if (status === "paused") {
    return {
      label: "Đã tạm dừng trả lời tự động",
      description: page.aiEnabled
        ? "Tin nhắn sẽ không được trả lời tự động cho đến khi bạn bật lại."
        : "Trả lời tự động đang tạm dừng và cũng đang tắt trong cài đặt Trang.",
    };
  }
  if (status === "disabled") {
    return {
      label: "Trả lời tự động đang tắt",
      description: "Trả lời tự động chưa được bật cho Trang Facebook này.",
    };
  }
  return {
    label: "Đang trả lời tự động",
    description: "Các hội thoại đủ điều kiện có thể được trả lời tự động.",
  };
}

function getAggregateStatus(pages: MessengerPageSetting[]) {
  const counts = { active: 0, paused: 0, disabled: 0 };
  for (const page of pages) counts[getPageStatus(page)] += 1;

  const total = pages.length;
  if (total === 0) {
    return { label: "Chưa có Trang Facebook", tone: "disabled" as const };
  }
  if (counts.active === total) {
    return {
      label: total === 1 ? "Đang trả lời tự động" : `Đang trả lời tự động · ${total} trang`,
      tone: "active" as const,
    };
  }
  if (counts.paused === total) {
    return {
      label: total === 1 ? "Đã tạm dừng trả lời tự động" : `Đã tạm dừng · ${total} trang`,
      tone: "paused" as const,
    };
  }
  if (counts.disabled === total) {
    return {
      label: total === 1 ? "Trả lời tự động đang tắt" : `Đang tắt · ${total} trang`,
      tone: "disabled" as const,
    };
  }
  if (counts.active > 0) {
    return {
      label: `${counts.active}/${total} trang đang trả lời tự động`,
      tone: "mixed" as const,
    };
  }
  return {
    label: `Nhiều trạng thái · ${total} trang`,
    tone: "mixed" as const,
  };
}

function getStatusToneClass(tone: SummaryTone) {
  if (tone === "active") return "bg-acid";
  if (tone === "paused") return "bg-punch";
  if (tone === "mixed") return "bg-paper";
  return "";
}
