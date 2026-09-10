"use client";

import { useEffect, useState } from "react";
import { notificationsApi } from "@/lib/notifications";
import type { NotificationPreference } from "@/types/notification";
import { Switch } from "@/components/ui/switch";

/** The account-level notification domain, kept independent from ShopFollow. */
export function NotificationPreferences() {
  const [preferences, setPreferences] = useState<NotificationPreference[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState<Set<string>>(() => new Set());

  function setSavingCategory(category: string, pending: boolean) {
    setSaving((current) => {
      const next = new Set(current);
      if (pending) next.add(category);
      else next.delete(category);
      return next;
    });
  }

  useEffect(() => {
    let active = true;
    void notificationsApi
      .getPreferences()
      .then((result) => {
        if (active) setPreferences(result.preferences);
      })
      .catch(() => {
        if (active) setError("Không thể tải cài đặt thông báo.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function toggle(preference: NotificationPreference) {
    if (!preference.emailCanDisable || saving.has(preference.category)) return;
    const previous = preference.emailEnabled;
    const next = !previous;
    setPreferences((items) =>
      items.map((item) =>
        item.category === preference.category
          ? { ...item, emailEnabled: next }
          : item,
      ),
    );
    setSavingCategory(preference.category, true);
    setError("");
    try {
      const result = await notificationsApi.updatePreference(
        preference.category,
        next,
      );
      const updated = result.preferences.find(
        (item) => item.category === preference.category,
      );
      if (updated) {
        setPreferences((items) =>
          items.map((item) =>
            item.category === preference.category ? updated : item,
          ),
        );
      }
    } catch {
      setPreferences((items) =>
        items.map((item) =>
          item.category === preference.category
            ? { ...item, emailEnabled: previous }
            : item,
        ),
      );
      setError("Không thể lưu cài đặt. Vui lòng thử lại.");
    } finally {
      setSavingCategory(preference.category, false);
    }
  }

  return (
    <section
      className="mt-8"
      aria-labelledby="system-notification-settings-heading"
    >
      <div className="border-b-2 border-black pb-4">
        <p className="text-sm font-black uppercase">Tài khoản</p>
        <h2
          id="system-notification-settings-heading"
          className="mt-2 text-2xl font-black sm:text-3xl"
        >
          Thông báo hệ thống
        </h2>
        <p className="mt-2 max-w-3xl text-sm font-semibold sm:text-base">
          Các cập nhật quan trọng về đơn hàng, thanh toán và tài khoản của bạn.
          Email giao dịch bắt buộc vẫn luôn được gửi.
        </p>
      </div>

      {error ? (
        <p
          className="mt-4 border-2 border-black bg-punch p-3 text-sm font-bold"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      {loading ? (
        <div
          className="mt-6 space-y-3"
          aria-label="Đang tải cài đặt thông báo hệ thống"
          aria-busy="true"
        >
          {Array.from({ length: 5 }).map((_, index) => (
            <div
              key={index}
              className="flex min-h-[84px] items-center justify-between gap-4 border-2 border-black bg-white p-4"
            >
              <div className="min-w-0 flex-1">
                <div className="h-5 w-40 animate-pulse bg-black/10" />
                <div className="mt-2 h-4 w-full max-w-sm animate-pulse bg-black/10" />
              </div>
              <div className="h-7 w-14 shrink-0 animate-pulse border-2 border-black bg-black/10" />
            </div>
          ))}
        </div>
      ) : preferences.length === 0 && !error ? (
        <p className="mt-6 border-2 border-black bg-white p-4 text-sm font-semibold">
          Chưa có cài đặt thông báo hệ thống.
        </p>
      ) : (
        <div className="mt-6 space-y-3">
          {preferences.map((preference) => (
            <div
              key={preference.category}
              className="flex items-center justify-between gap-4 border-2 border-black bg-white p-4"
              aria-busy={saving.has(preference.category)}
            >
              <div className="min-w-0">
                <h3 className="font-black uppercase">{preference.label}</h3>
                <p className="mt-1 text-sm font-semibold">
                  {preference.description}
                </p>
              </div>
              <div className="shrink-0">
                {preference.emailCanDisable ? (
                  <Switch
                    checked={preference.emailEnabled}
                    disabled={saving.has(preference.category)}
                    onCheckedChange={() => void toggle(preference)}
                    aria-label={`Email ${preference.label}`}
                  />
                ) : (
                  <span className="text-xs font-black uppercase">Bắt buộc</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
