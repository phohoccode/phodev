"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, RefreshCw, Save, Settings } from "lucide-react";
import { useAdminMaintenance } from "@/components/admin/admin-maintenance-context";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Toast } from "@/components/ui/toast";
import { maintenanceApi } from "@/lib/maintenance";

type MaintenanceForm = {
  enabled: boolean;
  message: string;
  startsAt: string;
  endsAt: string;
};

const emptyForm: MaintenanceForm = {
  enabled: false,
  message: "",
  startsAt: "",
  endsAt: "",
};

export default function AdminSystemPage() {
  const { status, loading, error, refresh, setStatus } = useAdminMaintenance();
  const [form, setForm] = useState<MaintenanceForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  useEffect(() => {
    if (!status) return;
    setForm({
      enabled: status.enabled,
      message: status.message ?? "",
      startsAt: toDatetimeLocal(status.startsAt),
      endsAt: toDatetimeLocal(status.endsAt),
    });
  }, [status]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  function requestSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationError = validateForm(form);
    if (validationError) {
      setToast({ message: validationError, type: "error" });
      return;
    }
    setConfirmOpen(true);
  }

  async function save() {
    setSaving(true);
    try {
      const updated = await maintenanceApi.update({
        enabled: form.enabled,
        message: form.message.trim() || null,
        startsAt: toIsoOrNull(form.startsAt),
        endsAt: toIsoOrNull(form.endsAt),
      });
      setStatus(updated);
      setConfirmOpen(false);
      setToast({
        message: updated.enabled
          ? "Đã bật chế độ bảo trì."
          : "Đã tắt chế độ bảo trì.",
        type: "success",
      });
    } catch (requestError) {
      setToast({
        message:
          requestError instanceof Error
            ? requestError.message
            : "Không thể cập nhật chế độ bảo trì.",
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  if (loading && !status) {
    return <AdminLoadingState label="Đang tải trạng thái hệ thống..." />;
  }

  if (!status) {
    return (
      <AdminErrorState
        message={error || "Không thể tải trạng thái hệ thống."}
        onRetry={() => void refresh()}
      />
    );
  }

  const enabledChanged = form.enabled !== status.enabled;
  const confirmTitle = enabledChanged
    ? form.enabled
      ? "Bật chế độ bảo trì?"
      : "Tắt chế độ bảo trì?"
    : "Lưu thay đổi bảo trì?";
  const confirmDescription = enabledChanged
    ? form.enabled
      ? "Người dùng và người bán sẽ tạm thời không thể sử dụng website hoặc các API nghiệp vụ. Admin và endpoint hệ thống quan trọng vẫn hoạt động."
      : "Người dùng và người bán sẽ có thể truy cập website trở lại ngay sau khi backend xác nhận."
    : "Nội dung thông báo và thời gian dự kiến sẽ được cập nhật. Các mốc thời gian chỉ dùng để hiển thị, không tự bật hoặc tắt bảo trì.";

  return (
    <div className="space-y-6">
      {toast ? <Toast message={toast.message} type={toast.type} /> : null}

      <section className="neo-panel bg-paper p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-black uppercase text-muted">Admin</p>
            <h1 className="mt-1 neo-page-title">Chế độ bảo trì</h1>
            <p className="mt-2 max-w-2xl text-sm font-semibold leading-6 text-muted">
              Kiểm soát trạng thái truy cập website và thông báo hiển thị cho
              người dùng.
            </p>
          </div>
          <span className="grid h-14 w-14 shrink-0 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
            <Settings aria-hidden="true" className="h-6 w-6" />
          </span>
        </div>
      </section>

      <form onSubmit={requestSave} className="neo-card bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 border-b-2 border-black pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-black uppercase text-muted">
              Trạng thái hiện tại
            </p>
            <p className="mt-1 text-lg font-black uppercase text-black sm:text-xl">
              {status.enabled
                ? "Hệ thống đang bảo trì"
                : "Website đang hoạt động"}
            </p>
          </div>
          <Switch
            checked={form.enabled}
            onCheckedChange={(enabled) =>
              setForm((current) => ({ ...current, enabled }))
            }
            disabled={saving}
            aria-label="Chế độ bảo trì"
            onLabel="Bật"
            offLabel="Tắt"
          />
        </div>

        <div className="mt-6 grid gap-5">
          <label className="grid gap-2">
            <span className="neo-label">Thông báo hiển thị</span>
            <textarea
              value={form.message}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  message: event.target.value,
                }))
              }
              maxLength={1000}
              rows={5}
              className="neo-input min-h-32 resize-y py-3"
              placeholder="Hệ thống đang được nâng cấp. Vui lòng quay lại sau."
              disabled={saving}
            />
            <span className="text-right text-xs font-bold text-muted">
              {form.message.length}/1000
            </span>
          </label>

          <div className="grid gap-5 lg:grid-cols-2">
            <label className="grid gap-2">
              <span className="neo-label">Bắt đầu dự kiến</span>
              <Input
                type="datetime-local"
                value={form.startsAt}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    startsAt: event.target.value,
                  }))
                }
                disabled={saving}
              />
            </label>
            <label className="grid gap-2">
              <span className="neo-label">Dự kiến hoàn tất</span>
              <Input
                type="datetime-local"
                value={form.endsAt}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    endsAt: event.target.value,
                  }))
                }
                disabled={saving}
              />
            </label>
          </div>

          <p className="border-2 border-black bg-cyber p-3 text-sm font-bold leading-6 shadow-brutal-sm">
            Các mốc thời gian chỉ là thông tin dự kiến hiển thị cho người dùng;
            hệ thống không tự động bật hoặc tắt bảo trì.
          </p>
        </div>

        <div className="mt-6 flex flex-col gap-3 border-t-2 border-black pt-5 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            onClick={() => void refresh()}
            disabled={saving || loading}
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Tải lại
          </Button>
          <Button type="submit" variant="yellow" disabled={saving}>
            <Save aria-hidden="true" className="h-4 w-4" />
            {saving ? "Đang lưu..." : "Lưu thay đổi"}
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmOpen}
        title={confirmTitle}
        description={confirmDescription}
        confirmText={
          enabledChanged
            ? form.enabled
              ? "Bật bảo trì"
              : "Tắt bảo trì"
            : "Lưu thay đổi"
        }
        variant={form.enabled ? "danger" : "default"}
        loading={saving}
        onConfirm={save}
        onClose={() => {
          if (!saving) setConfirmOpen(false);
        }}
      />
    </div>
  );
}

function toDatetimeLocal(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function toIsoOrNull(value: string) {
  return value ? new Date(value).toISOString() : null;
}

function validateForm(form: MaintenanceForm) {
  if (form.message.trim().length > 1000) {
    return "Thông báo không được vượt quá 1000 ký tự.";
  }
  if (
    form.startsAt &&
    form.endsAt &&
    new Date(form.endsAt) <= new Date(form.startsAt)
  ) {
    return "Thời gian hoàn tất phải sau thời gian bắt đầu.";
  }
  return "";
}
