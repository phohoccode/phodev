"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Eye, EyeOff, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import {
  AdminFilterField,
  AdminListToolbar,
} from "@/components/admin/admin-list-toolbar";
import { StatusBadge } from "@/components/admin/status-badge";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { InputDialog } from "@/components/ui/input-dialog";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { getUserFacingErrorMessage } from "@/lib/api";
import type { AdminCategory } from "@/types/admin";

export default function AdminCategoriesPage() {
  const [items, setItems] = useState<AdminCategory[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [q, setQ] = useState("");
  const appliedQRef = useRef("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminCategory | null>(null);
  const [editTarget, setEditTarget] = useState<AdminCategory | null>(null);
  const [visibilityTarget, setVisibilityTarget] =
    useState<AdminCategory | null>(null);

  const editFields = useMemo(
    () => [
      {
        name: "name",
        label: "Tên danh mục",
        value: editTarget?.name ?? "",
        required: true,
      },
      {
        name: "description",
        label: "Mô tả",
        value: editTarget?.description ?? "",
      },
    ],
    [editTarget],
  );

  async function load(nextPage = meta.page, nextQ = appliedQRef.current) {
    try {
      setLoading(true);
      setLoadError("");
      const result = await adminApi.categories({
        q: nextQ.trim() || undefined,
        page: nextPage,
      });
      setItems(result.items);
      setMeta(pageMeta(result));
    } catch (error) {
      const safeMessage = getUserFacingErrorMessage(
        error,
        "Không thể tải danh mục.",
      );
      setLoadError(safeMessage);
      setToastType("error");
      setMessage(safeMessage);
    } finally {
      setLoading(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      setSaving(true);
      await adminApi.createCategory({ name, description, isActive: true });
      setName("");
      setDescription("");
      setToastType("success");
      setMessage("Đã tạo danh mục");
      await load();
    } catch (error) {
      setToastType("error");
      setMessage(getUserFacingErrorMessage(error, "Không thể tạo danh mục."));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!deleteTarget) return;
    try {
      setActionId(deleteTarget.id);
      await adminApi.deleteCategory(deleteTarget.id);
      setToastType("success");
      setMessage("Đã xóa danh mục");
      setDeleteTarget(null);
      await load();
    } catch (error) {
      setToastType("error");
      setMessage(getUserFacingErrorMessage(error, "Không thể xóa danh mục."));
    } finally {
      setActionId(null);
    }
  }

  async function edit(values: Record<string, string>) {
    if (!editTarget) return;
    try {
      setActionId(editTarget.id);
      await adminApi.updateCategory(editTarget.id, {
        name: values.name,
        description: values.description || undefined,
      });
      setToastType("success");
      setMessage("Đã cập nhật danh mục");
      setEditTarget(null);
      await load();
    } catch (error) {
      setToastType("error");
      setMessage(getUserFacingErrorMessage(error, "Không thể cập nhật danh mục."));
    } finally {
      setActionId(null);
    }
  }

  async function toggle(category: AdminCategory) {
    try {
      setActionId(category.id);
      await adminApi.updateCategory(category.id, {
        isActive: !category.isActive,
      });
      setToastType("success");
      setMessage("Đã cập nhật trạng thái danh mục");
      await load();
    } catch (error) {
      setToastType("error");
      setMessage(getUserFacingErrorMessage(error, "Không thể cập nhật danh mục."));
    } finally {
      setActionId(null);
    }
  }

  useEffect(() => {
    void load(1);
  }, []);

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    appliedQRef.current = q.trim();
    void load(1, appliedQRef.current);
  }

  function resetFilters() {
    setQ("");
    appliedQRef.current = "";
    void load(1);
  }

  return (
    <div>
      <AdminPageHeader
        title="Quản lý danh mục"
        description="Tạo và sắp xếp danh mục để người mua dễ tìm sản phẩm."
        toolbar={
          <AdminListToolbar
            onSubmit={submitFilters}
            onReset={resetFilters}
            canReset={Boolean(q.trim())}
            loading={loading}
          >
            <AdminFilterField
              label="Tìm kiếm"
              className="min-w-0 flex-1 basis-full"
            >
              <Input
                value={q}
                onChange={(event) => setQ(event.target.value)}
                placeholder="Tên danh mục hoặc đường dẫn..."
                aria-label="Tìm danh mục"
              />
            </AdminFilterField>
          </AdminListToolbar>
        }
      />

      <form
        onSubmit={submit}
        className="neo-card mb-6 grid gap-3 bg-white p-4 md:grid-cols-[1fr_1fr_auto]"
      >
        <Input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Tên danh mục"
        />
        <Input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Mô tả"
        />
        <Button type="submit" variant="pink" disabled={saving}>
          {saving ? (
            <Loader2
              aria-hidden="true"
              className="h-4 w-4 shrink-0 animate-spin"
            />
          ) : (
            <Plus aria-hidden="true" className="h-4 w-4 shrink-0" />
          )}
          {saving ? "Đang tạo..." : "Tạo"}
        </Button>
      </form>

      <div className="neo-card overflow-x-auto bg-white p-4">
        <table className="w-full min-w-[720px] text-left">
          <thead>
            <tr className="border-b-2 border-black">
              <th className="p-3">Tên</th>
              <th className="p-3">Đường dẫn</th>
              <th className="p-3">Trạng thái</th>
              <th className="p-3">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading && items.length === 0 ? (
              <tr>
                <td colSpan={4} className="p-4">
                  <AdminLoadingState label="ĐANG TẢI DANH MỤC..." />
                </td>
              </tr>
            ) : null}
            {items.map((c) => (
              <tr
                key={c.id}
                className="border-b-2 border-black last:border-b-0"
              >
                <td className="p-3 font-black">{c.name}</td>
                <td className="p-3 font-semibold">{c.slug}</td>
                <td className="p-3">
                  <StatusBadge
                    value={c.isActive ? "active" : "hidden"}
                    domain="category"
                  />
                </td>
                <td className="p-3">
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-10"
                      disabled={actionId === c.id}
                      onClick={() => setEditTarget(c)}
                    >
                      <Pencil aria-hidden="true" className="h-4 w-4 shrink-0" />
                      Sửa
                    </Button>
                    <ActionMenu
                      label={`Thao tác với danh mục ${c.name}`}
                      disabled={actionId === c.id}
                      items={[
                        {
                          key: "visibility",
                          label: c.isActive ? "Ẩn danh mục" : "Hiện danh mục",
                          icon: c.isActive ? (
                            <EyeOff
                              className="h-4 w-4 shrink-0"
                              aria-hidden="true"
                            />
                          ) : (
                            <Eye
                              className="h-4 w-4 shrink-0"
                              aria-hidden="true"
                            />
                          ),
                          onSelect: () => setVisibilityTarget(c),
                        },
                        {
                          key: "delete",
                          label: "Xóa danh mục",
                          icon: (
                            <Trash2
                              className="h-4 w-4 shrink-0"
                              aria-hidden="true"
                            />
                          ),
                          destructive: true,
                          separatorBefore: true,
                          onSelect: () => setDeleteTarget(c),
                        },
                      ]}
                    />
                  </div>
                </td>
              </tr>
            ))}
            {!loading && loadError && items.length === 0 ? (
              <tr>
                <td colSpan={4} className="p-4">
                  <AdminErrorState
                    message="Không thể tải danh mục. Vui lòng thử lại."
                    onRetry={() => void load(meta.page)}
                  />
                </td>
              </tr>
            ) : null}
            {!loading && !loadError && items.length === 0 ? (
              <tr>
                <td colSpan={4} className="p-6">
                  <AdminEmptyState title="Chưa có danh mục nào." />
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
        <AdminPagination {...meta} disabled={loading} onPageChange={load} />
      </div>

      <InputDialog
        open={Boolean(editTarget)}
        title="Sửa danh mục"
        fields={editFields}
        confirmText="Lưu"
        cancelText="Hủy"
        loading={Boolean(actionId)}
        onConfirm={edit}
        onClose={() => setEditTarget(null)}
      />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xóa danh mục"
        description={`Xóa danh mục "${deleteTarget?.name ?? ""}"?`}
        confirmText="Xóa"
        cancelText="Hủy"
        variant="danger"
        loading={Boolean(actionId)}
        onConfirm={remove}
        onClose={() => setDeleteTarget(null)}
      />
      <ConfirmDialog
        open={Boolean(visibilityTarget)}
        title={
          visibilityTarget?.isActive ? "Ẩn danh mục này?" : "Hiện danh mục này?"
        }
        description={
          visibilityTarget?.isActive
            ? "Danh mục sẽ không còn hiển thị công khai cho người mua."
            : "Danh mục sẽ hiển thị công khai trở lại cho người mua."
        }
        confirmText={
          visibilityTarget?.isActive ? "Ẩn danh mục" : "Hiện danh mục"
        }
        variant={visibilityTarget?.isActive ? "danger" : "default"}
        loading={Boolean(actionId)}
        onConfirm={async () => {
          if (!visibilityTarget) return;
          await toggle(visibilityTarget);
          setVisibilityTarget(null);
        }}
        onClose={() => {
          if (!actionId) setVisibilityTarget(null);
        }}
      >
        {visibilityTarget ? (
          <div className="border-2 border-black bg-paper p-3 text-sm font-bold shadow-brutal-sm">
            <p>Danh mục: {visibilityTarget.name}</p>
            <p>
              Trạng thái hiện tại:{" "}
              {visibilityTarget.isActive ? "Đang hiển thị" : "Đang ẩn"}
            </p>
            <p>
              Trạng thái sau thao tác:{" "}
              {visibilityTarget.isActive ? "Ẩn" : "Hiển thị"}
            </p>
          </div>
        ) : null}
      </ConfirmDialog>
      <Toast message={message} type={toastType} />
    </div>
  );
}
