"use client";

import { useEffect, useState } from "react";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import { adminApi } from "@/lib/admin";
import type { AdminUser } from "@/types/admin";
import type { UserRole } from "@/types/user";
import { useAuth } from "@/components/auth/auth-provider";

export default function AdminUsersPage() {
  const [items, setItems] = useState<AdminUser[]>([]);
  const [q, setQ] = useState("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);
  const { user: currentUser } = useAuth();

  async function load(nextPage = meta.page) {
    try {
      setLoading(true);
      const result = await adminApi.users({ q, page: nextPage });
      setItems(result.items);
      setMeta(pageMeta(result));
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error ? error.message : "Không thể tải người dùng",
      );
    } finally {
      setLoading(false);
    }
  }

  async function action(id: string, fn: () => Promise<unknown>, ok: string) {
    try {
      setActionId(id);
      await fn();
      setToastType("success");
      setMessage(ok);
      await load();
    } catch (error) {
      setToastType("error");
      setMessage(error instanceof Error ? error.message : "Thao tác thất bại");
    } finally {
      setActionId(null);
    }
  }

  const handleCheckSelfAction = (id: string) => {
    if (id === currentUser?.id) {
      setToastType("error");
      setMessage("Bạn không thể thực hiện thao tác này trên chính mình");
      return true;
    }
    return false;
  };

  useEffect(() => {
    void load(1);
  }, []);

  return (
    <div>
      <AdminPageHeader
        title="Quản lý người dùng"
        description="Danh sách người dùng, vai trò và trạng thái của họ."
        toolbar={
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm email, tên đăng nhập..."
            />
            <Button type="button" variant="pink" onClick={() => load(1)}>
              Tìm kiếm
            </Button>
          </div>
        }
      />
      <div className="neo-card overflow-x-auto bg-white p-4">
        <table className="w-full min-w-[820px] table-fixed text-left">
          <colgroup>
            <col className="w-[260px]" />
            <col className="w-[120px]" />
            <col className="w-[130px]" />
            <col className="w-[180px]" />
            <col className="w-[260px]" />
          </colgroup>
          <thead>
            <tr className="border-b-2 border-black">
              <th className="p-3">Người dùng</th>
              <th className="p-3">Vai trò</th>
              <th className="p-3">Trạng thái</th>
              <th className="p-3">Shop</th>
              <th className="p-3">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="p-4">
                  <AdminLoadingState label="ĐANG TẢI NGƯỜI DÙNG..." />
                </td>
              </tr>
            ) : null}
            {!loading &&
              items.map((user) => (
                <tr
                  key={user.id}
                  className="border-b-2 border-black last:border-b-0"
                >
                  <td className="min-w-0 p-3">
                    <p className="break-all font-black" title={user.email}>
                      {user.email}
                    </p>
                    <p
                      className="truncate text-sm font-semibold text-muted"
                      title={user.fullName ?? user.username ?? undefined}
                    >
                      {user.fullName ?? user.username}
                    </p>
                  </td>
                  <td className="p-3">
                    <StatusBadge value={user.role.name} />
                  </td>
                  <td className="p-3">
                    <StatusBadge value={user.status} />
                  </td>
                  <td className="min-w-0 p-3 font-semibold">
                    <span
                      className="block truncate"
                      title={user.sellerProfile?.shopName ?? "-"}
                    >
                      {user.sellerProfile?.shopName ?? "-"}
                    </span>
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="yellow"
                        className="h-10"
                        disabled={actionId === user.id}
                        onClick={() => {
                          if (handleCheckSelfAction(user.id)) return;
                          action(
                            user.id,
                            () =>
                              adminApi.updateUserStatus(
                                user.id,
                                user.status === "active" ? "blocked" : "active",
                              ),
                            "Đã cập nhật trạng thái",
                          );
                        }}
                      >
                        {user.status === "active" ? "Khóa" : "Mở khóa"}
                      </Button>
                      {(["user", "seller", "admin"] as UserRole[]).map(
                        (role) => (
                          <Button
                            key={role}
                            type="button"
                            variant="secondary"
                            className="h-10"
                            disabled={
                              actionId === user.id || user.role.name === role
                            }
                            onClick={() => {
                              if (handleCheckSelfAction(user.id)) return;
                              action(
                                user.id,
                                () => adminApi.updateUserRole(user.id, role),
                                "Đã cập nhật vai trò",
                              );
                            }}
                          >
                            {role}
                          </Button>
                        ),
                      )}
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
