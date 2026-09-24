"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Toast } from "@/components/ui/toast";
import { chatApi } from "@/lib/chat";
import { getUserFacingErrorMessage } from "@/lib/api";
import type { QuickReply } from "@/types/chat";

const EMPTY_FORM = { title: "", content: "" };

export default function SellerQuickRepliesPage() {
  const [items, setItems] = useState<QuickReply[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingItem, setDeletingItem] = useState<QuickReply | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [toast, setToast] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  const sortedItems = useMemo(
    () =>
      [...items].sort((a, b) =>
        a.sortOrder === b.sortOrder
          ? new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          : a.sortOrder - b.sortOrder,
      ),
    [items],
  );

  async function load() {
    setLoading(true);
    try {
      const result = await chatApi.listQuickReplies();
      setItems(result);
      setError("");
    } catch (err) {
      setError(getUserFacingErrorMessage(err, "Không thể tải tin nhắn mẫu."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function showToast(message: string, type: "success" | "error" = "success") {
    setToastType(type);
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  }

  function resetForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
  }

  function edit(item: QuickReply) {
    setEditingId(item.id);
    setForm({ title: item.title, content: item.content });
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!form.title.trim() || !form.content.trim()) {
      showToast("Vui lòng nhập tiêu đề và nội dung mẫu.", "error");
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        const updated = await chatApi.updateQuickReply(editingId, {
          title: form.title.trim(),
          content: form.content.trim(),
        });
        setItems((current) =>
          current.map((item) => (item.id === updated.id ? updated : item)),
        );
        showToast("Đã cập nhật tin nhắn mẫu.");
      } else {
        const created = await chatApi.createQuickReply({
          title: form.title.trim(),
          content: form.content.trim(),
          sortOrder: sortedItems.length,
        });
        setItems((current) => [...current, created]);
        showToast("Đã tạo tin nhắn mẫu.");
      }
      resetForm();
    } catch (err) {
      showToast(getUserFacingErrorMessage(err, "Không thể lưu tin nhắn mẫu."), "error");
    } finally {
      setSaving(false);
    }
  }

  async function remove(item: QuickReply) {
    try {
      await chatApi.deleteQuickReply(item.id);
      setItems((current) => current.filter((reply) => reply.id !== item.id));
      if (editingId === item.id) resetForm();
      setDeletingItem(null);
      showToast("Đã xóa tin nhắn mẫu.");
    } catch (err) {
      showToast(getUserFacingErrorMessage(err, "Không thể xóa tin nhắn mẫu."), "error");
    }
  }

  async function move(index: number, direction: -1 | 1) {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= sortedItems.length) return;
    const next = [...sortedItems];
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    setItems(next.map((item, order) => ({ ...item, sortOrder: order })));
    try {
      const reordered = await chatApi.reorderQuickReplies(
        next.map((item) => item.id),
      );
      setItems(reordered);
    } catch (err) {
      await load();
      showToast(
        getUserFacingErrorMessage(err, "Không thể sắp xếp tin nhắn mẫu."),
        "error",
      );
    }
  }

  return (
    <div className="grid gap-5">
      <section className="neo-panel bg-acid p-5 sm:p-6">
        <p className="text-sm font-black uppercase text-black">
          Trung tâm người bán
        </p>
        <h1 className="neo-page-title mt-2">Tin nhắn mẫu</h1>
        <p className="mt-2 max-w-2xl text-sm font-bold text-black sm:text-base">
          Lưu các câu trả lời thường dùng để phản hồi người mua nhanh hơn.
        </p>
      </section>

      <form onSubmit={save} className="neo-card grid gap-4 bg-white p-5 sm:p-6">
        <div className="grid gap-2">
          <label className="text-sm font-black uppercase" htmlFor="quick-title">
            Tiêu đề tin nhắn mẫu
          </label>
          <input
            id="quick-title"
            value={form.title}
            onChange={(event) =>
              setForm((current) => ({ ...current, title: event.target.value }))
            }
            className="border-2 border-black bg-paper px-3 py-2 text-sm font-semibold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
            placeholder="Ví dụ: Hướng dẫn cài đặt"
            maxLength={120}
          />
        </div>
        <div className="grid gap-2">
          <label
            className="text-sm font-black uppercase"
            htmlFor="quick-content"
          >
            Nội dung tin nhắn mẫu
          </label>
          <textarea
            id="quick-content"
            value={form.content}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                content: event.target.value,
              }))
            }
            rows={4}
            className="resize-none border-2 border-black bg-paper px-3 py-2 text-sm font-semibold leading-6 shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
            placeholder="Ví dụ: Mã nguồn có README hướng dẫn chi tiết."
            maxLength={2000}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button className="sm:w-auto w-full" type="submit" variant="yellow" disabled={saving}>
            {saving ? (
              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
            ) : editingId ? (
              <Pencil aria-hidden="true" className="h-4 w-4" />
            ) : (
              <Plus aria-hidden="true" className="h-4 w-4" />
            )}
            {saving ? "Đang lưu..." : editingId ? "Cập nhật mẫu" : "Thêm mẫu"}
          </Button>
          {editingId ? (
            <Button type="button" variant="ghost" onClick={resetForm}>
              Hủy sửa
            </Button>
          ) : null}
        </div>
      </form>

      {loading ? (
        <AdminLoadingState label="ĐANG TẢI TIN NHẮN MẪU..." />
      ) : error ? (
        <div className="neo-card bg-white p-6">
          <p className="font-black uppercase text-black">
            Không thể tải tin nhắn mẫu.
          </p>
          <p className="mt-2 text-sm font-semibold text-muted">{error}</p>
          <Button
            type="button"
            variant="yellow"
            className="mt-4"
            onClick={load}
          >
            <RotateCcw aria-hidden="true" className="h-4 w-4 shrink-0" />
            Thử lại
          </Button>
        </div>
      ) : sortedItems.length === 0 ? (
        <div className="neo-card bg-white p-6">
          <p className="font-black uppercase text-black">Chưa có tin nhắn mẫu.</p>
          <p className="mt-2 text-sm font-semibold text-muted">
            Tạo mẫu đầu tiên để dùng nhanh trong cửa sổ nhắn tin.
          </p>
        </div>
      ) : (
        <div className="grid gap-3">
          {sortedItems.map((item, index) => (
            <article key={item.id} className="neo-card bg-white p-4">
              <div className="grid gap-3 lg:grid-cols-[1fr_auto] lg:items-start">
                <div className="min-w-0">
                  <p className="truncate text-base font-black uppercase text-black">
                    {item.title}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm font-semibold leading-6 text-muted">
                    {item.content}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    className="h-10 px-3"
                    onClick={() => edit(item)}
                  >
                    <Pencil aria-hidden="true" className="h-4 w-4" />
                    Sửa
                  </Button>
                  <ActionMenu
                    label={`Thao tác với tin nhắn mẫu ${item.title}`}
                    items={[
                      {
                        key: "move-up",
                        label: "Di chuyển lên",
                        icon: (
                          <ArrowUp className="h-4 w-4" aria-hidden="true" />
                        ),
                        disabled: index === 0,
                        onSelect: () => move(index, -1),
                      },
                      {
                        key: "move-down",
                        label: "Di chuyển xuống",
                        icon: (
                          <ArrowDown className="h-4 w-4" aria-hidden="true" />
                        ),
                        disabled: index === sortedItems.length - 1,
                        onSelect: () => move(index, 1),
                      },
                      {
                        key: "delete",
                        label: "Xóa",
                        icon: <Trash2 className="h-4 w-4" aria-hidden="true" />,
                        destructive: true,
                        separatorBefore: true,
                        onSelect: () => setDeletingItem(item),
                      },
                    ]}
                  />
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Dialog
        open={Boolean(deletingItem)}
        title="Xóa tin nhắn mẫu"
        onClose={() => setDeletingItem(null)}
      >
        <p className="text-sm font-bold leading-6 text-black">
          Bạn có chắc muốn xóa mẫu{" "}
          <span className="font-black">{deletingItem?.title}</span>?
        </p>
        <Button
          type="button"
          variant="pink"
          className="mt-4 w-full"
          onClick={() => {
            if (deletingItem) void remove(deletingItem);
          }}
        >
          <Trash2 aria-hidden="true" className="h-4 w-4 shrink-0" />
          Xóa tin nhắn mẫu
        </Button>
      </Dialog>

      <Toast message={toast} type={toastType} />
    </div>
  );
}
