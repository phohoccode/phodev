"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Clock3,
  HardDrive,
  RefreshCw,
  Save,
  Settings,
} from "lucide-react";
import { useAdminMaintenance } from "@/components/admin/admin-maintenance-context";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { Button, buttonClassName } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { maintenanceApi } from "@/lib/maintenance";
import {
  getMaintenanceModeLabel,
  getMaintenanceScopeLabel,
} from "@/lib/maintenance-labels";
import type {
  MaintenanceMode,
  MaintenanceScope,
  MaintenanceStatus,
} from "@/types/maintenance";

type MaintenanceForm = {
  mode: MaintenanceMode;
  message: string;
  startsAt: string;
  endsAt: string;
  blockedScopes: MaintenanceScope[];
};

type MaintenanceStartMode = "NOW" | "SCHEDULED";

const modes: Array<{
  value: MaintenanceMode;
  description: string;
}> = [
  { value: "OFF", description: "Website hoạt động bình thường." },
  {
    value: "HARD",
    description: "Khóa toàn bộ trải nghiệm user/seller.",
  },
  {
    value: "READ_ONLY",
    description: "Cho phép xem, chặn thao tác ghi dữ liệu.",
  },
  {
    value: "PARTIAL",
    description: "Chỉ khóa các chức năng được chọn.",
  },
];

const scopes: Array<{
  value: MaintenanceScope;
  description: string;
}> = [
  {
    value: "CHECKOUT",
    description: "Giỏ hàng, tạo đơn và tạo payment.",
  },
  {
    value: "CHAT",
    description: "Tin nhắn, quick reply và realtime chat.",
  },
  {
    value: "UPLOADS",
    description: "Tải ảnh, source file và tệp đính kèm.",
  },
  {
    value: "SELLER_OPERATIONS",
    description: "Sửa sản phẩm, hồ sơ và yêu cầu rút tiền.",
  },
  {
    value: "REVIEWS_REPORTS",
    description: "Đánh giá, báo cáo và tranh chấp.",
  },
  {
    value: "DOWNLOADS",
    description: "Tải source đã mua; danh sách vẫn xem được.",
  },
];

const emptyForm: MaintenanceForm = {
  mode: "OFF",
  message: "",
  startsAt: "",
  endsAt: "",
  blockedScopes: [],
};

export default function AdminSystemPage() {
  const { status, loading, error, refresh, setStatus } = useAdminMaintenance();
  const [form, setForm] = useState<MaintenanceForm>(emptyForm);
  const [startMode, setStartMode] = useState<MaintenanceStartMode>("NOW");
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  useEffect(() => {
    if (!status) return;
    setForm({
      mode: status.configuredMode,
      message: status.message ?? "",
      startsAt: toDatetimeLocal(status.startsAt),
      endsAt: toDatetimeLocal(status.endsAt),
      blockedScopes: status.blockedScopes,
    });
    setStartMode(
      status.state === "SCHEDULED_NOT_STARTED" && status.startsAt
        ? "SCHEDULED"
        : "NOW",
    );
  }, [status]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  function requestSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationError = validateForm(form, startMode);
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
        enabled: form.mode !== "OFF",
        mode: form.mode,
        message: form.message.trim() || null,
        startsAt:
          form.mode === "OFF" || startMode === "NOW"
            ? null
            : toIsoOrNull(form.startsAt),
        endsAt: form.mode === "OFF" ? null : toIsoOrNull(form.endsAt),
        blockedScopes: form.mode === "PARTIAL" ? form.blockedScopes : [],
      });
      setStatus(updated);
      setConfirmOpen(false);
      setToast({ message: successMessage(updated), type: "success" });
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

  const scheduled = form.mode !== "OFF" && startMode === "SCHEDULED";
  const startTimeError =
    form.mode !== "OFF" ? validateStartTime(form.startsAt, startMode) : "";
  const endTimeError =
    form.mode !== "OFF"
      ? validateEndTime(form.startsAt, form.endsAt, startMode)
      : "";
  const confirmTitle =
    form.mode === "OFF"
      ? "Tắt hoặc hủy lịch bảo trì?"
      : scheduled
        ? `Lên lịch ${getMaintenanceModeLabel(form.mode)}?`
        : form.mode === "HARD"
          ? "Áp dụng bảo trì toàn hệ thống?"
          : `Áp dụng ${getMaintenanceModeLabel(form.mode)}?`;
  const confirmDescription = confirmationDescription(form, startMode);

  return (
    <div className="space-y-6">
      {toast ? <Toast message={toast.message} type={toast.type} /> : null}

      <section className="neo-panel bg-paper p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-black uppercase text-muted">
              Quản trị viên
            </p>
            <h1 className="mt-1 neo-page-title">Chế độ bảo trì</h1>
            <p className="mt-2 max-w-2xl text-sm font-semibold leading-6 text-muted">
              Chọn chế độ bảo trì, các chức năng bị ảnh hưởng và thời gian áp
              dụng. Hệ thống sẽ tự động xử lý thời gian chính xác.
            </p>
          </div>
          <span className="grid h-14 w-14 shrink-0 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
            <Settings aria-hidden="true" className="h-6 w-6" />
          </span>
        </div>
      </section>

      <section className="neo-card flex flex-col gap-4 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-black uppercase text-muted">
            Vận hành lưu trữ
          </p>
          <h2 className="mt-1 text-xl font-black uppercase text-black">
            Dọn dẹp Cloudflare R2
          </h2>
          <p className="mt-2 text-sm font-semibold leading-6 text-muted">
            Theo dõi retry queue, lỗi terminal và đưa tác vụ FAILED vào hàng đợi
            lại an toàn.
          </p>
        </div>
        <Link
          href="/admin/system/r2-cleanup"
          className={buttonClassName("yellow", "shrink-0")}
        >
          <HardDrive aria-hidden="true" className="h-4 w-4" />
          Mở vận hành R2
        </Link>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <StatusCard
          label="Trạng thái hiện tại"
          value={effectiveLabel(status)}
          detail={
            status.nextTransitionAt
              ? `Chuyển trạng thái lúc ${formatDateTime(status.nextTransitionAt)}`
              : "Không có chuyển trạng thái tự động sắp tới."
          }
          active={status.active}
        />
        <StatusCard
          label="Cấu hình"
          value={getMaintenanceModeLabel(status.configuredMode)}
          detail={configuredDetail(status)}
          active={status.configuredMode !== "OFF"}
        />
      </section>

      <form onSubmit={requestSave} className="neo-card bg-white p-5 sm:p-6">
        <div className="mb-5 border-b-2 border-black pb-4">
          <p className="text-xs font-black uppercase text-muted">
            Cấu hình đang chỉnh sửa
          </p>
          <p className="mt-1 text-sm font-semibold text-muted">
            Các lựa chọn bên dưới chỉ có hiệu lực sau khi bạn áp dụng thay đổi.
          </p>
        </div>

        <fieldset disabled={saving}>
          <legend className="neo-label">Chế độ vận hành</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {modes.map((mode) => {
              const selected = form.mode === mode.value;
              return (
                <label
                  key={mode.value}
                  className={`cursor-pointer border-2 border-black p-4 shadow-brutal-sm transition ${selected ? "bg-acid" : "bg-white hover:bg-canvas"}`}
                >
                  <input
                    type="radio"
                    name="maintenance-mode"
                    value={mode.value}
                    checked={selected}
                    onChange={() =>
                      setForm((current) => ({ ...current, mode: mode.value }))
                    }
                    className="sr-only"
                  />
                  <span className="block text-sm font-black uppercase">
                    {getMaintenanceModeLabel(mode.value)}
                  </span>
                  <span className="mt-1 block text-sm font-semibold text-muted">
                    {mode.description}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {form.mode === "PARTIAL" ? (
          <fieldset
            disabled={saving}
            className="mt-6 border-t-2 border-black pt-5"
          >
            <legend className="neo-label">Chức năng bị khóa</legend>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {scopes.map((scope) => {
                const checked = form.blockedScopes.includes(scope.value);
                return (
                  <label
                    key={scope.value}
                    className={`cursor-pointer border-2 border-black p-3 shadow-brutal-sm ${checked ? "bg-cyber" : "bg-white"}`}
                  >
                    <span className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleScope(scope.value, setForm)}
                        className="mt-1 h-4 w-4 accent-black"
                      />
                      <span>
                        <span className="block text-sm font-black uppercase">
                          {getMaintenanceScopeLabel(scope.value)}
                        </span>
                        <span className="mt-1 block text-xs font-semibold text-muted">
                          {scope.description}
                        </span>
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        ) : null}

        <div className="mt-6 grid gap-5 border-t-2 border-black pt-5">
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
              rows={4}
              className="neo-input min-h-28 resize-y py-3"
              placeholder="Thông báo ngắn gọn cho người dùng."
              disabled={saving}
            />
            <span className="text-right text-xs font-bold text-muted">
              {form.message.length}/1000
            </span>
          </label>

          {form.mode !== "OFF" ? (
            <div className="grid gap-5">
              <fieldset disabled={saving}>
                <legend className="neo-label">Thời gian bắt đầu</legend>
                <div
                  className="mt-3 grid gap-3 sm:grid-cols-2"
                  role="radiogroup"
                  aria-label="Cách bắt đầu chế độ bảo trì"
                >
                  {(
                    [
                      {
                        value: "NOW",
                        label: "Bắt đầu ngay",
                        description:
                          "Có hiệu lực ngay sau khi lưu cấu hình.",
                      },
                      {
                        value: "SCHEDULED",
                        label: "Lên lịch",
                        description:
                          "Tự động bắt đầu vào thời gian được chọn.",
                      },
                    ] as const
                  ).map((option) => {
                    const selected = startMode === option.value;
                    return (
                      <label
                        key={option.value}
                        className={`cursor-pointer border-2 border-black p-4 shadow-brutal-sm transition ${selected ? "bg-acid" : "bg-white hover:bg-canvas"}`}
                      >
                        <span className="flex items-start gap-3">
                          <input
                            type="radio"
                            name="maintenance-start-mode"
                            value={option.value}
                            checked={selected}
                            onChange={() => setStartMode(option.value)}
                            className="mt-1 h-4 w-4 accent-black"
                          />
                          <span>
                            <span className="block text-sm font-black uppercase">
                              {option.label}
                            </span>
                            <span className="mt-1 block text-sm font-semibold text-muted">
                              {option.description}
                            </span>
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <div
                className={`grid gap-5 ${startMode === "SCHEDULED" ? "lg:grid-cols-2" : ""}`}
              >
                {startMode === "SCHEDULED" ? (
                  <label className="grid gap-2">
                    <span className="neo-label">
                      Bắt đầu theo giờ địa phương
                    </span>
                    <Input
                      type="datetime-local"
                      value={form.startsAt}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          startsAt: event.target.value,
                        }))
                      }
                      aria-invalid={Boolean(startTimeError)}
                      aria-describedby={
                        startTimeError ? "maintenance-start-error" : undefined
                      }
                      disabled={saving}
                    />
                    {startTimeError ? (
                      <span
                        id="maintenance-start-error"
                        className="text-sm font-bold text-red-700"
                      >
                        {startTimeError}
                      </span>
                    ) : (
                      <span className="text-sm font-semibold text-muted">
                        Chế độ sẽ tự động có hiệu lực vào thời gian đã chọn.
                      </span>
                    )}
                  </label>
                ) : null}

                <label className="grid gap-2">
                  <span className="neo-label">
                    Kết thúc theo giờ địa phương
                  </span>
                  <Input
                    type="datetime-local"
                    value={form.endsAt}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        endsAt: event.target.value,
                      }))
                    }
                    aria-invalid={Boolean(endTimeError)}
                    aria-describedby="maintenance-end-help"
                    disabled={saving}
                  />
                  <span
                    id="maintenance-end-help"
                    className={`text-sm font-semibold ${endTimeError ? "text-red-700" : "text-muted"}`}
                  >
                    {endTimeError ||
                      "Để trống nếu muốn chế độ tiếp tục cho đến khi Quản trị viên tự tắt."}
                  </span>
                </label>
              </div>

              <p className="flex items-start gap-2 border-2 border-black bg-cyber p-3 text-sm font-bold leading-6 shadow-brutal-sm">
                <Clock3 aria-hidden="true" className="mt-1 h-4 w-4 shrink-0" />
                <span>
                  {startMode === "NOW"
                    ? "Chế độ sẽ có hiệu lực ngay sau khi bạn áp dụng thay đổi. Thời gian hiển thị theo múi giờ địa phương của bạn."
                    : "Chế độ sẽ tự động có hiệu lực vào thời gian đã chọn. Thời gian hiển thị theo múi giờ địa phương của bạn."}
                </span>
              </p>
            </div>
          ) : (
            <p className="border-2 border-black bg-cyber p-3 text-sm font-bold leading-6 shadow-brutal-sm">
              Chọn áp dụng thay đổi để tắt chế độ bảo trì và hủy lịch đang chờ.
            </p>
          )}
        </div>

        <div className="mt-6 flex flex-col gap-3 border-t-2 border-black pt-5 sm:flex-row sm:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row">
            {status.state === "SCHEDULED_NOT_STARTED" ? (
              <Button
                type="button"
                variant="pink"
                onClick={() => {
                  setForm((current) => ({
                    ...current,
                    mode: "OFF",
                    startsAt: "",
                    endsAt: "",
                    blockedScopes: [],
                  }));
                  setConfirmOpen(true);
                }}
                disabled={saving}
              >
                Hủy lịch bảo trì
              </Button>
            ) : null}
            <Button
              type="button"
              variant="secondary"
              onClick={() => void refresh()}
              disabled={saving || loading}
            >
              <RefreshCw aria-hidden="true" className="h-4 w-4" />
              Tải lại
            </Button>
          </div>
          <Button
            type="submit"
            variant="yellow"
            disabled={saving || Boolean(startTimeError || endTimeError)}
          >
            <Save aria-hidden="true" className="h-4 w-4" />
            {saving ? "Đang áp dụng..." : "Áp dụng thay đổi"}
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmOpen}
        title={confirmTitle}
        description={confirmDescription}
        confirmText={
          form.mode === "OFF"
            ? "Xác nhận tắt"
            : scheduled
              ? "Lên lịch"
              : form.mode === "HARD"
                ? "Áp dụng ngay"
                : "Áp dụng"
        }
        variant={form.mode === "HARD" && !scheduled ? "danger" : "default"}
        loading={saving}
        onConfirm={save}
        onClose={() => {
          if (!saving) setConfirmOpen(false);
        }}
      />
    </div>
  );
}

function StatusCard({
  label,
  value,
  detail,
  active,
}: {
  label: string;
  value: string;
  detail: string;
  active: boolean;
}) {
  return (
    <article className={`neo-card p-5 ${active ? "bg-punch" : "bg-white"}`}>
      <div className="flex items-start gap-3">
        <div>
          <p className="text-xs font-black uppercase text-muted">{label}</p>
          <p className="mt-1 text-lg font-black uppercase">{value}</p>
          <p className="mt-2 text-sm font-semibold leading-6 text-muted">
            {detail}
          </p>
        </div>
      </div>
    </article>
  );
}

function toggleScope(
  scope: MaintenanceScope,
  setForm: React.Dispatch<React.SetStateAction<MaintenanceForm>>,
) {
  setForm((current) => ({
    ...current,
    blockedScopes: current.blockedScopes.includes(scope)
      ? current.blockedScopes.filter((item) => item !== scope)
      : [...current.blockedScopes, scope],
  }));
}

function effectiveLabel(status: MaintenanceStatus) {
  if (!status.active) return getMaintenanceModeLabel("OFF");
  return getMaintenanceModeLabel(status.mode);
}

function configuredDetail(status: MaintenanceStatus) {
  if (status.state === "SCHEDULED_NOT_STARTED" && status.startsAt) {
    return `Đã lên lịch bắt đầu ${formatDateTime(status.startsAt)}.`;
  }
  if (status.state === "SCHEDULE_EXPIRED")
    return "Lịch đã kết thúc; hệ thống hiện hoạt động bình thường.";
  if (status.startsAt || status.endsAt) {
    return `${status.startsAt ? `Từ ${formatDateTime(status.startsAt)}` : "Hiệu lực ngay"}${status.endsAt ? ` đến ${formatDateTime(status.endsAt)}` : ", không có giờ kết thúc"}.`;
  }
  return status.configuredMode === "OFF"
    ? "Không có lịch đang chờ."
    : "Đang áp dụng ngay, không giới hạn thời gian.";
}

function confirmationDescription(
  form: MaintenanceForm,
  startMode: MaintenanceStartMode,
) {
  if (form.mode === "OFF")
    return "Cấu hình và lịch hiện tại sẽ được hủy; user/seller hoạt động bình thường trở lại.";
  if (startMode === "SCHEDULED" && form.startsAt) {
    const start = formatDateTime(toIsoOrNull(form.startsAt)!);
    const end = form.endsAt
      ? formatDateTime(toIsoOrNull(form.endsAt)!)
      : "Không đặt; tiếp tục cho đến khi Quản trị viên tự tắt";
    return `${getMaintenanceModeLabel(form.mode)} sẽ được lên lịch. Bắt đầu: ${start}. Kết thúc: ${end}.`;
  }
  if (form.mode === "HARD")
    return "Chế độ sẽ có hiệu lực ngay sau khi xác nhận. User và Seller sẽ tạm thời không thể sử dụng hệ thống; Quản trị viên và các luồng phục hồi thiết yếu vẫn hoạt động.";
  if (form.mode === "READ_ONLY")
    return "Sau khi xác nhận, người dùng vẫn có thể xem nội dung nhưng các thao tác thay đổi dữ liệu sẽ tạm thời bị khóa.";
  return `Sau khi xác nhận, các chức năng sau sẽ tạm ngưng: ${form.blockedScopes.map(getMaintenanceScopeLabel).join(", ")}.`;
}

function successMessage(status: MaintenanceStatus) {
  if (status.configuredMode === "OFF") return "Đã tắt hoặc hủy lịch bảo trì.";
  if (status.state === "SCHEDULED_NOT_STARTED") return "Đã lưu lịch bảo trì.";
  if (status.state === "SCHEDULE_EXPIRED") {
    return "Đã lưu cấu hình; lịch đã kết thúc và không còn hiệu lực.";
  }
  return `Đã bật ${getMaintenanceModeLabel(status.mode)}.`;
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

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function validateForm(
  form: MaintenanceForm,
  startMode: MaintenanceStartMode,
) {
  if (form.message.trim().length > 1000)
    return "Thông báo không được vượt quá 1000 ký tự.";
  if (form.mode === "PARTIAL" && form.blockedScopes.length === 0) {
    return "Chế độ bảo trì một phần cần ít nhất một chức năng bị khóa.";
  }
  if (form.mode === "OFF") return "";
  const startTimeError = validateStartTime(form.startsAt, startMode);
  if (startTimeError) return startTimeError;
  const endTimeError = validateEndTime(
    form.startsAt,
    form.endsAt,
    startMode,
  );
  if (endTimeError) return endTimeError;
  return "";
}

function validateStartTime(
  startsAt: string,
  startMode: MaintenanceStartMode,
) {
  if (startMode === "NOW") return "";
  if (!startsAt) return "Vui lòng chọn thời gian bắt đầu.";
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime())) return "Thời gian bắt đầu không hợp lệ.";
  if (start.getTime() <= Date.now()) {
    return 'Thời gian bắt đầu phải ở tương lai. Nếu muốn áp dụng ngay, hãy chọn "Bắt đầu ngay".';
  }
  return "";
}

function validateEndTime(
  startsAt: string,
  endsAt: string,
  startMode: MaintenanceStartMode,
) {
  if (!endsAt) return "";
  const end = new Date(endsAt);
  if (Number.isNaN(end.getTime())) return "Thời gian kết thúc không hợp lệ.";
  const effectiveStart =
    startMode === "SCHEDULED" && startsAt
      ? new Date(startsAt).getTime()
      : Date.now();
  if (end.getTime() <= effectiveStart) {
    return startMode === "SCHEDULED"
      ? "Thời gian kết thúc phải sau thời gian bắt đầu."
      : "Thời gian kết thúc phải ở tương lai.";
  }
  return "";
}
