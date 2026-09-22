"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { announcementsApi, type PublicAnnouncement } from "@/lib/announcements";
import { cn } from "@/lib/utils";
import type { AnnouncementType } from "@/types/admin";

const STORAGE_KEY = "dismissed_announcement_ids";

const typeLabels: Record<AnnouncementType, string> = {
  INFO: "Thông báo",
  WARNING: "Cảnh báo",
  SUCCESS: "Tin tốt",
  ERROR: "Quan trọng",
};

const typeClasses: Record<AnnouncementType, string> = {
  INFO: "bg-cyber",
  WARNING: "bg-acid",
  SUCCESS: "bg-grass",
  ERROR: "bg-punch",
};

const icons = {
  INFO: Info,
  WARNING: AlertTriangle,
  SUCCESS: CheckCircle2,
  ERROR: XCircle,
} satisfies Record<AnnouncementType, typeof Info>;

function readDismissedIds() {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    if (!value) return new Set<string>();
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return new Set<string>();
    return new Set(
      parsed.filter((item): item is string => typeof item === "string"),
    );
  } catch {
    return new Set<string>();
  }
}

function writeDismissedIds(ids: Set<string>) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...ids]));
  } catch {
    // LocalStorage may be unavailable in private browsing.
  }
}

export function AnnouncementPopup() {
  const [items, setItems] = useState<PublicAnnouncement[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<string> | null>(null);
  const [visibleId, setVisibleId] = useState<string | null>(null);

  useEffect(() => {
    const ids = readDismissedIds();
    setDismissedIds(ids);

    let cancelled = false;
    announcementsApi
      .active()
      .then((response) => {
        if (!cancelled) setItems(response.items);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const current = useMemo(() => {
    if (!dismissedIds) return null;
    return items.find((item) => !dismissedIds.has(item.id)) ?? null;
  }, [dismissedIds, items]);

  useEffect(() => {
    setVisibleId(current?.id ?? null);
  }, [current?.id]);

  if (!current || visibleId !== current.id) return null;

  const activeAnnouncement = current;
  const Icon = icons[activeAnnouncement.type];

  function dismiss() {
    const next = new Set(dismissedIds ?? []);
    next.add(activeAnnouncement.id);
    writeDismissedIds(next);
    setDismissedIds(next);
    setVisibleId(null);
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4">
      <div
        className="w-full max-w-lg border-2 border-black bg-white p-5 shadow-brutal-lg"
        role="dialog"
        aria-modal="true"
        aria-labelledby="announcement-title"
      >
        <div className="flex items-start justify-between gap-4 border-b-2 border-black pb-4">
          <div className="flex min-w-0 items-start gap-3">
            <span
              className={cn(
                "grid h-12 w-12 shrink-0 place-items-center border-2 border-black shadow-brutal-sm",
                typeClasses[activeAnnouncement.type],
              )}
            >
              <Icon className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-black uppercase text-muted">
                {typeLabels[activeAnnouncement.type]}
              </p>
              <h2
                id="announcement-title"
                className="mt-1 break-words text-lg font-black uppercase leading-tight text-black sm:text-xl line-clamp-3"
              >
                {activeAnnouncement.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={dismiss}
            className="grid h-10 w-10 shrink-0 place-items-center border-2 border-black bg-paper shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-punch focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
            aria-label="Đóng thông báo"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-5 whitespace-pre-wrap max-h-96 overflow-y-auto break-words text-sm font-semibold leading-7 text-black">
          {activeAnnouncement.content}
        </p>

        <div className="mt-6 flex justify-end">
          <Button type="button" onClick={dismiss}>
            Đã hiểu
          </Button>
        </div>
      </div>
    </div>
  );
}
