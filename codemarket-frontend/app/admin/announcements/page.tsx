"use client";

import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { Bell, Eye, EyeOff, Loader2, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { adminApi } from "@/lib/admin";
import { getUserFacingErrorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Announcement, AnnouncementType } from "@/types/admin";
import { Button } from "@/components/ui/button";
import { ActionMenu } from "@/components/ui/action-menu";
import { AdminPagination } from "@/components/admin/admin-pagination";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import {
  AdminFilterField,
  AdminListToolbar,
} from "@/components/admin/admin-list-toolbar";
import { StatusBadge } from "@/components/admin/status-badge";

type FormState = {
  title: string;
  content: string;
  type: AnnouncementType;
  isActive: boolean;
  startsAt: string;
  endsAt: string;
};

const initialForm: FormState = {
  title: "",
  content: "",
  type: "INFO",
  isActive: true,
  startsAt: "",
  endsAt: "",
};

const typeLabels: Record<AnnouncementType, string> = {
  INFO: "Thông tin",
  WARNING: "Cảnh báo",
  SUCCESS: "Thành công",
  ERROR: "Lỗi",
};

const typeClasses: Record<AnnouncementType, string> = {
  INFO: "bg-cyber",
  WARNING: "bg-acid",
  SUCCESS: "bg-grass",
  ERROR: "bg-punch",
};

function formatDate(value?: string | null) {
  if (!value) return "Không giới hạn";
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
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

function getErrorMessage(error: unknown) {
  return getUserFacingErrorMessage(error, "Không thể hoàn tất thao tác.");
}

export default function AdminAnnouncementsPage() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [q, setQ] = useState("");
  const appliedQRef = useRef("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [form, setForm] = useState<FormState>(initialForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);
  const [confirm, setConfirm] = useState<{
    title: string;
    description: string;
    confirmText: string;
    variant?: "default" | "danger";
    onConfirm: () => Promise<void>;
  } | null>(null);

  const sortedItems = useMemo(
    () =>
      [...items].sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
    [items],
  );

  const loadData = useCallback(async (nextPage = 1, nextQ = "") => {
    setLoading(true);
    try {
      const response = await adminApi.announcementsPage({
        q: nextQ.trim() || undefined,
        page: nextPage,
        limit: 20,
      });
      setItems(response.items);
      setPage(response.page);
      setTotalPages(response.totalPages);
    } catch (error) {
      setToast({ message: getErrorMessage(error), type: "error" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(1, "");
  }, [loadData]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  function resetForm() {
    setForm(initialForm);
    setEditingId(null);
  }

  function validateForm() {
    if (!form.title.trim()) return "Vui lòng nhập tiêu đề thông báo.";
    if (!form.content.trim()) return "Vui lòng nhập nội dung thông báo.";
    if (
      form.startsAt &&
      form.endsAt &&
      new Date(form.endsAt) <= new Date(form.startsAt)
    ) {
      return "Thời gian kết thúc phải sau thời gian bắt đầu.";
    }
    return "";
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const error = validateForm();
    if (error) {
      setToast({ message: error, type: "error" });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        content: form.content.trim(),
        type: form.type,
        isActive: form.isActive,
        startsAt: toIsoOrNull(form.startsAt),
        endsAt: toIsoOrNull(form.endsAt),
      };
      const saved = editingId
        ? await adminApi.updateAnnouncement(editingId, payload)
        : await adminApi.createAnnouncement(payload);

      setItems((current) =>
        editingId
          ? current.map((item) => (item.id === saved.id ? saved : item))
          : [saved, ...current],
      );
      setToast({
        message: editingId
          ? "Cập nhật thông báo thành công."
          : "Tạo thông báo thành công.",
        type: "success",
      });
      resetForm();
    } catch (error) {
      setToast({ message: getErrorMessage(error), type: "error" });
    } finally {
      setSaving(false);
    }
  }

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    appliedQRef.current = q.trim();
    void loadData(1, appliedQRef.current);
  }

  function resetFilters() {
    setQ("");
    appliedQRef.current = "";
    void loadData(1, "");
  }

  function handleEdit(item: Announcement) {
    setEditingId(item.id);
    setForm({
      title: item.title,
      content: item.content,
      type: item.type,
      isActive: item.isActive,
      startsAt: toDatetimeLocal(item.startsAt),
      endsAt: toDatetimeLocal(item.endsAt),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openToggleConfirm(item: Announcement) {
    setConfirm({
      title: item.isActive ? "Tắt thông báo?" : "Bật thông báo?",
      description: item.isActive
        ? "Thông báo này sẽ không còn hiển thị cho người dùng."
        : "Thông báo này sẽ được đưa vào danh sách hiển thị nếu còn trong thời gian hiệu lực.",
      confirmText: item.isActive ? "Tắt thông báo" : "Bật thông báo",
      onConfirm: async () => {
        const updated = await adminApi.toggleAnnouncement(item.id);
        setItems((current) =>
          current.map((entry) => (entry.id === updated.id ? updated : entry)),
        );
        setToast({
          message: "Cập nhật trạng thái thông báo thành công.",
          type: "success",
        });
      },
    });
  }

  function openDeleteConfirm(item: Announcement) {
    setConfirm({
      title: "Xóa thông báo?",
      description: `Thông báo "${item.title}" sẽ bị xóa khỏi hệ thống.`,
      confirmText: "Xóa thông báo",
      variant: "danger",
      onConfirm: async () => {
        await adminApi.deleteAnnouncement(item.id);
        setItems((current) => current.filter((entry) => entry.id !== item.id));
        if (editingId === item.id) resetForm();
        setToast({ message: "Xóa thông báo thành công.", type: "success" });
      },
    });
  }

  async function handleConfirmAction() {
    if (!confirm) return;
    setActionLoading(true);
    try {
      await confirm.onConfirm();
      setConfirm(null);
    } catch (error) {
      setToast({ message: getErrorMessage(error), type: "error" });
    } finally {
      setActionLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {toast ? <Toast message={toast.message} type={toast.type} /> : null}

      <AdminPageHeader
        title="Thông báo hệ thống"
        description="Tạo và quản lý thông báo hiển thị cho người dùng trên toàn website."
        actions={
          <span className="grid h-14 w-14 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
            <Bell aria-hidden="true" className="h-6 w-6" />
          </span>
        }
      />

      <form
        onSubmit={handleSubmit}
        className="neo-card grid gap-4 bg-white p-5"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-xl font-black uppercase text-black">
            {editingId ? "Sửa thông báo" : "Tạo thông báo"}
          </h2>
          {editingId ? (
            <Button type="button" variant="secondary" onClick={resetForm}>
              Hủy sửa
            </Button>
          ) : null}
        </div>

        <div className="grid gap-4 lg:grid-cols-[1fr_220px]">
          <label className="grid gap-2 text-sm font-black uppercase text-black">
            Tiêu đề
            <Input
              value={form.title}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  title: event.target.value,
                }))
              }
              maxLength={120}
              placeholder="Nhập tiêu đề ngắn gọn"
            />
          </label>
          <label className="grid gap-2 text-sm font-black uppercase text-black">
            Loại thông báo
            <select
              value={form.type}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  type: event.target.value as AnnouncementType,
                }))
              }
              className="neo-input h-12"
            >
              {Object.entries(typeLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="grid gap-2 text-sm font-black uppercase text-black">
          Nội dung
          <textarea
            value={form.content}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                content: event.target.value,
              }))
            }
            rows={5}
            className="neo-input min-h-32 resize-y"
            placeholder="Nhập nội dung thông báo"
          />
        </label>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="grid gap-2 text-sm font-black uppercase text-black">
            Thời gian bắt đầu
            <Input
              type="datetime-local"
              value={form.startsAt}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  startsAt: event.target.value,
                }))
              }
            />
          </label>
          <label className="grid gap-2 text-sm font-black uppercase text-black">
            Thời gian kết thúc
            <Input
              type="datetime-local"
              value={form.endsAt}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  endsAt: event.target.value,
                }))
              }
            />
          </label>
        </div>

        <label className="flex items-center gap-3 text-sm font-black uppercase text-black">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                isActive: event.target.checked,
              }))
            }
            className="h-5 w-5 accent-black"
          />
          Hiển thị thông báo
        </label>

        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={saving}>
            {saving ? (
              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
            ) : editingId ? (
              <Save aria-hidden="true" className="h-4 w-4" />
            ) : (
              <Plus aria-hidden="true" className="h-4 w-4" />
            )}
            {saving
              ? "Đang lưu..."
              : editingId
                ? "Lưu thay đổi"
                : "Tạo thông báo"}
          </Button>
        </div>
      </form>

      <AdminListToolbar
        onSubmit={submitFilters}
        onReset={resetFilters}
        canReset={Boolean(q.trim())}
        loading={loading}
        submitLabel="Tìm kiếm"
      >
        <AdminFilterField
          label="Tìm kiếm"
          className="min-w-0 flex-1 basis-full"
        >
          <Input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Tiêu đề hoặc nội dung thông báo..."
            aria-label="Tìm thông báo"
          />
        </AdminFilterField>
      </AdminListToolbar>

      <div className="neo-card overflow-hidden bg-white">
        <div className="border-b-2 border-black p-5">
          <h2 className="text-xl font-black uppercase text-black">
            Danh sách thông báo
          </h2>
        </div>

        {loading && sortedItems.length === 0 ? (
          <div className="p-5">
            <AdminLoadingState label="ĐANG TẢI THÔNG BÁO..." />
          </div>
        ) : sortedItems.length === 0 ? (
          <div className="p-5 text-sm font-black uppercase text-muted">
            {q.trim()
              ? "Không tìm thấy thông báo phù hợp."
              : "Chưa có thông báo hệ thống."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[920px] w-full border-collapse text-left text-sm">
              <thead className="bg-paper">
                <tr className="border-b-2 border-black">
                  <th className="p-3 font-black uppercase">Tiêu đề</th>
                  <th className="p-3 font-black uppercase">Loại</th>
                  <th className="p-3 font-black uppercase">Trạng thái</th>
                  <th className="p-3 font-black uppercase">Thời gian</th>
                  <th className="p-3 font-black uppercase">Ngày tạo</th>
                  <th className="p-3 font-black uppercase">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {sortedItems.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b-2 border-black last:border-b-0"
                  >
                    <td className="max-w-xs p-3">
                      <p
                        className="truncate font-black text-black"
                        title={item.title}
                      >
                        {item.title}
                      </p>
                      <p className="line-clamp-3 text-sm font-semibold leading-5 text-muted">
                        {item.content}
                      </p>
                    </td>
                    <td className="p-3">
                      <span
                        className={cn(
                          "inline-flex border-2 whitespace-nowrap border-black px-2 py-1 text-xs font-black uppercase shadow-brutal-sm",
                          typeClasses[item.type],
                        )}
                      >
                        {typeLabels[item.type] ?? "Thông báo"}
                      </span>
                    </td>
                    <td className="p-3">
                      <StatusBadge
                        value={item.isActive ? "active" : "inactive"}
                        domain="user"
                        label={item.isActive ? "Đang bật" : "Đã tắt"}
                      />
                    </td>
                    <td className="p-3 text-sm font-bold leading-5 text-muted">
                      <p className="whitespace-nowrap">
                        Bắt đầu: {formatDate(item.startsAt)}
                      </p>
                      <p className="whitespace-nowrap">
                        Kết thúc: {formatDate(item.endsAt)}
                      </p>
                    </td>
                    <td className="p-3 text-sm font-bold text-muted whitespace-nowrap">
                      {formatDate(item.createdAt)}
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          className="h-10 px-3 text-xs"
                          onClick={() => handleEdit(item)}
                        >
                          <Pencil aria-hidden="true" className="h-4 w-4" />
                          Sửa
                        </Button>
                        <ActionMenu
                          label={`Thao tác với thông báo ${item.title}`}
                          items={[
                            {
                              key: "toggle",
                              label: item.isActive
                                ? "Tắt thông báo"
                                : "Bật thông báo",
                              icon: item.isActive ? (
                                <EyeOff aria-hidden="true" className="h-4 w-4" />
                              ) : (
                                <Eye aria-hidden="true" className="h-4 w-4" />
                              ),
                              onSelect: () => openToggleConfirm(item),
                            },
                            {
                              key: "delete",
                              label: "Xóa thông báo",
                              icon: (
                                <Trash2
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                              ),
                              destructive: true,
                              separatorBefore: true,
                              onSelect: () => openDeleteConfirm(item),
                            },
                          ]}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {loading && sortedItems.length > 0 ? (
        <p className="text-sm font-black uppercase text-muted" role="status">
          Đang cập nhật danh sách thông báo...
        </p>
      ) : null}
      <AdminPagination
        page={page}
        totalPages={totalPages}
        disabled={loading}
        onPageChange={(nextPage) =>
          void loadData(nextPage, appliedQRef.current)
        }
      />

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.title ?? ""}
        description={confirm?.description ?? ""}
        confirmText={confirm?.confirmText}
        variant={confirm?.variant}
        loading={actionLoading}
        onConfirm={handleConfirmAction}
        onClose={() => {
          if (!actionLoading) setConfirm(null);
        }}
      />
    </div>
  );
}
