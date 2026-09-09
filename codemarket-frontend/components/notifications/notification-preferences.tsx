"use client";

import { useEffect, useState } from "react";
import { notificationsApi } from "@/lib/notifications";
import type { NotificationPreference } from "@/types/notification";
import { Switch } from "@/components/ui/switch";

export function NotificationPreferences() {
  const [preferences, setPreferences] = useState<NotificationPreference[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    void notificationsApi
      .getPreferences()
      .then((result) => setPreferences(result.preferences))
      .catch(() => setError("Không thể tải cài đặt thông báo."))
      .finally(() => setLoading(false));
  }, []);

  async function toggle(preference: NotificationPreference) {
    if (!preference.emailCanDisable) return;
    const next = !preference.emailEnabled;
    setPreferences((items) =>
      items.map((item) =>
        item.category === preference.category
          ? { ...item, emailEnabled: next }
          : item,
      ),
    );
    setSaving(preference.category);
    try {
      const result = await notificationsApi.updatePreference(
        preference.category,
        next,
      );
      setPreferences(result.preferences);
    } catch {
      setPreferences((items) =>
        items.map((item) =>
          item.category === preference.category
            ? { ...item, emailEnabled: preference.emailEnabled }
            : item,
        ),
      );
      setError("Không thể lưu cài đặt. Vui lòng thử lại.");
    } finally {
      setSaving(null);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-3 py-6 sm:px-6">
      <section className="neo-panel bg-paper p-5 sm:p-8">
        <p className="text-sm font-black uppercase">Tài khoản</p>
        <h1 className="neo-page-title mt-2">Cài đặt thông báo</h1>
        <p className="mt-2 text-sm font-semibold">
          Bạn luôn nhận được thông báo trong ứng dụng. Email giao dịch quan
          trọng không thể tắt.
        </p>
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
            aria-label="Đang tải cài đặt thông báo"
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

                <div className="shrink-0">
                  <div className="h-7 w-14 animate-pulse border-2 border-black bg-black/10" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-6 space-y-3">
            {preferences.map((preference) => (
              <div
                key={preference.category}
                className="flex items-center justify-between gap-4 border-2 border-black bg-white p-4"
              >
                <div>
                  <h2 className="font-black uppercase">{preference.label}</h2>
                  <p className="mt-1 text-sm font-semibold">
                    {preference.description}
                  </p>
                </div>
                <div className="shrink-0">
                  {preference.emailCanDisable ? (
                    <Switch
                      checked={preference.emailEnabled}
                      disabled={saving === preference.category}
                      onCheckedChange={() => void toggle(preference)}
                      aria-label={`Email ${preference.label}`}
                    />
                  ) : (
                    <span className="text-xs font-black uppercase">
                      Bắt buộc
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
