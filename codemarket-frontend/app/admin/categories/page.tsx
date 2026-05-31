"use client";

import { FormEvent, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import { adminApi } from "@/lib/admin";
import type { AdminCategory } from "@/types/admin";

export default function AdminCategoriesPage() {
  const [items, setItems] = useState<AdminCategory[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);

  async function load(nextPage = meta.page) {
    try {
      setLoading(true);
      const result = await adminApi.categories({ page: nextPage });
      setItems(result.items);
      setMeta(pageMeta(result));
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error ? error.message : "Không thể tải danh mục",
      );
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
      setMessage(error instanceof Error ? error.message : "Tạo danh mục thất bại");
    } finally {
      setSaving(false);
    }
  }
  async function remove(id: string) {
    if (!window.confirm("Xóa danh mục này?")) return;
    try {
      setActionId(id);
      await adminApi.deleteCategory(id);
      setToastType("success");
      setMessage("Đã xóa danh mục");
      await load();
    } catch (error) {
      setToastType("error");
      setMessage(error instanceof Error ? error.message : "Xóa danh mục thất bại");
    } finally {
      setActionId(null);
    }
  }
  async function edit(category: AdminCategory) {
    const nextName = window.prompt("Tên danh mục", category.name);
    if (!nextName) return;
    const nextDescription =
      window.prompt("Mô tả", category.description ?? "") ?? undefined;
    try {
      setActionId(category.id);
      await adminApi.updateCategory(category.id, {
        name: nextName,
        description: nextDescription,
      });
      setToastType("success");
      setMessage("Đã cập nhật danh mục");
      await load();
    } catch (error) {
      setToastType("error");
      setMessage(error instanceof Error ? error.message : "Cập nhật thất bại");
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
      setMessage(error instanceof Error ? error.message : "Cập nhật thất bại");
    } finally {
      setActionId(null);
    }
  }
  useEffect(() => {
    void load(1);
  }, []);

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <h1 className="text-4xl font-black uppercase text-black">Danh mục</h1>
      </div>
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
          {saving ? "Đang tạo..." : "Tạo"}
        </Button>
      </form>
      <div className="neo-card overflow-x-auto bg-white p-4">
        <table className="w-full min-w-[720px] text-left">
          <thead>
            <tr className="border-b-2 border-black">
              <th className="p-3">Tên</th>
              <th className="p-3">Slug</th>
              <th className="p-3">Trạng thái</th>
              <th className="p-3">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={4} className="p-6 text-center font-black uppercase text-muted">Đang tải danh mục...</td>
              </tr>
            ) : null}
            {!loading && items.map((c) => (
              <tr
                key={c.id}
                className="border-b-2 border-black last:border-b-0"
              >
                <td className="p-3 font-black">{c.name}</td>
                <td className="p-3 font-semibold">{c.slug}</td>
                <td className="p-3">
                  <StatusBadge value={c.isActive ? "active" : "hidden"} />
                </td>
                <td className="p-3">
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-10"
                      disabled={actionId === c.id}
                      onClick={() => edit(c)}
                    >
                      Sửa
                    </Button>
                    <Button
                      type="button"
                      variant="yellow"
                      className="h-10"
                      disabled={actionId === c.id}
                      onClick={() => toggle(c)}
                    >
                      {c.isActive ? "Ẩn" : "Hiện"}
                    </Button>
                    <Button
                      type="button"
                      variant="pink"
                      className="h-10"
                      disabled={actionId === c.id}
                      onClick={() => remove(c.id)}
                    >
                      Xóa
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <AdminPagination {...meta} onPageChange={load} />
      </div>
      <Toast message={message} type={toastType} />
    </div>
  );
}
