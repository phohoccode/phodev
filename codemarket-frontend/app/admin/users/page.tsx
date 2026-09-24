"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Lock, Shield, Store, Unlock, User } from "lucide-react";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import {
  AdminFilterField,
  AdminListToolbar,
  adminFilterControlClassName,
} from "@/components/admin/admin-list-toolbar";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ConfirmationSummary } from "@/components/ui/confirmation-summary";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import { adminApi } from "@/lib/admin";
import { getUserFacingErrorMessage } from "@/lib/api";
import type { AdminUser } from "@/types/admin";
import type { UserRole } from "@/types/user";
import { useAuth } from "@/components/auth/auth-provider";

export default function AdminUsersPage() {
  const [items, setItems] = useState<AdminUser[]>([]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"active" | "blocked" | "">("");
  const [role, setRole] = useState<UserRole | "">("");
  const appliedQRef = useRef("");
  const appliedStatusRef = useRef<"active" | "blocked" | "">("");
  const appliedRoleRef = useRef<UserRole | "">("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    user: AdminUser;
    type: "status" | "role";
    next: string;
  } | null>(null);
  const { user: currentUser } = useAuth();

  async function load(
    nextPage = meta.page,
    nextQ = appliedQRef.current,
    nextStatus = appliedStatusRef.current,
    nextRole = appliedRoleRef.current,
  ) {
    try {
      setLoading(true);
      setLoadError("");
      const result = await adminApi.users({
        q: nextQ.trim() || undefined,
        status: nextStatus || undefined,
        role: nextRole || undefined,
        page: nextPage,
      });
      setItems(result.items);
      setMeta(pageMeta(result));
    } catch (error) {
      setLoadError(
        getUserFacingErrorMessage(error, "Không thể tải người dùng."),
      );
      setToastType("error");
      setMessage(
        getUserFacingErrorMessage(error, "Không thể tải người dùng."),
      );
    } finally {
      setLoading(false);
    }
  }

  async function action(
    id: string,
    fn: () => Promise<unknown>,
    ok: string,
    failure: string,
  ) {
    try {
      setActionId(id);
      await fn();
      setToastType("success");
      setMessage(ok);
      await load();
    } catch (error) {
      setToastType("error");
      setMessage(getUserFacingErrorMessage(error, failure));
    } finally {
      setActionId(null);
    }
  }

  async function confirmAction() {
    if (!pendingAction) return;
    const { user, type, next } = pendingAction;
    await action(
      user.id,
      () =>
        type === "status"
          ? adminApi.updateUserStatus(user.id, next as "active" | "blocked")
          : adminApi.updateUserRole(user.id, next as UserRole),
      type === "status"
        ? next === "blocked"
          ? "Đã khóa tài khoản."
          : "Đã mở khóa tài khoản."
        : "Đã cập nhật vai trò.",
      type === "status"
        ? "Không thể cập nhật trạng thái tài khoản. Vui lòng thử lại."
        : "Không thể cập nhật vai trò. Vui lòng thử lại.",
    );
    setPendingAction(null);
  }

  const handleCheckSelfAction = (id: string) => {
    if (id === currentUser?.id) {
      setToastType("error");
      setMessage("Bạn không thể thay đổi tài khoản đang đăng nhập.");
      return true;
    }
    return false;
  };

  useEffect(() => {
    void load(1);
  }, []);

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    appliedQRef.current = q.trim();
    appliedStatusRef.current = status;
    appliedRoleRef.current = role;
    void load(
      1,
      appliedQRef.current,
      appliedStatusRef.current,
      appliedRoleRef.current,
    );
  }

  function resetFilters() {
    setQ("");
    setStatus("");
    setRole("");
    appliedQRef.current = "";
    appliedStatusRef.current = "";
    appliedRoleRef.current = "";
    void load(1);
  }

  return (
    <div>
      <AdminPageHeader
        title="Quản lý người dùng"
        description="Danh sách người dùng, vai trò và trạng thái của họ."
        toolbar={
          <AdminListToolbar
            onSubmit={submitFilters}
            onReset={resetFilters}
            canReset={Boolean(q.trim() || status || role)}
            loading={loading}
          >
            <AdminFilterField
              label="Tìm kiếm"
              className="min-w-0 flex-1 basis-full"
            >
              <Input
                value={q}
                onChange={(event) => setQ(event.target.value)}
                placeholder="Email, tên đăng nhập..."
                aria-label="Tìm người dùng"
              />
            </AdminFilterField>
            <AdminFilterField label="Vai trò">
              <select
                value={role}
                onChange={(event) =>
                  setRole(event.target.value as UserRole | "")
                }
                className={adminFilterControlClassName}
                aria-label="Lọc vai trò người dùng"
              >
                <option value="">Tất cả vai trò</option>
                <option value="user">Người dùng</option>
                <option value="seller">Người bán</option>
                <option value="admin">Quản trị viên</option>
              </select>
            </AdminFilterField>
            <AdminFilterField label="Trạng thái">
              <select
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as "active" | "blocked" | "")
                }
                className={adminFilterControlClassName}
                aria-label="Lọc trạng thái người dùng"
              >
                <option value="">Tất cả trạng thái</option>
                <option value="active">Đang hoạt động</option>
                <option value="blocked">Đã khóa</option>
              </select>
            </AdminFilterField>
          </AdminListToolbar>
        }
      />
      <div className="neo-card overflow-x-auto bg-white p-4">
        <table className="w-full min-w-[820px] text-left">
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
              <th className="p-3">Cửa hàng</th>
              <th className="p-3">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading && items.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-4">
                  <AdminLoadingState label="ĐANG TẢI NGƯỜI DÙNG..." />
                </td>
              </tr>
            ) : null}
            {items.map((user) => (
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
                  <StatusBadge value={user.role.name} domain="role" />
                </td>
                <td className="p-3">
                  <StatusBadge value={user.status} domain="user" />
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
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="yellow"
                      className="h-10"
                      disabled={actionId === user.id}
                      onClick={() => {
                        if (handleCheckSelfAction(user.id)) return;
                        setPendingAction({
                          user,
                          type: "status",
                          next: user.status === "active" ? "blocked" : "active",
                        });
                      }}
                    >
                      {user.status === "active" ? (
                        <Lock aria-hidden="true" className="h-4 w-4 shrink-0" />
                      ) : (
                        <Unlock
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0"
                        />
                      )}
                      {user.status === "active" ? "Khóa" : "Mở khóa"}
                    </Button>
                    <ActionMenu
                      label={`Thao tác với người dùng ${user.email}`}
                      disabled={actionId === user.id}
                      items={(["user", "seller", "admin"] as UserRole[])
                        .filter((role) => user.role.name !== role)
                        .map((role) => ({
                          key: `role-${role}`,
                          label:
                            role === "admin"
                              ? "Đặt vai trò quản trị viên"
                              : role === "seller"
                                ? "Đặt vai trò người bán"
                                : "Đặt vai trò người dùng",
                          icon:
                            role === "admin" ? (
                              <Shield
                                aria-hidden="true"
                                className="h-4 w-4 shrink-0"
                              />
                            ) : role === "seller" ? (
                              <Store
                                aria-hidden="true"
                                className="h-4 w-4 shrink-0"
                              />
                            ) : (
                              <User
                                aria-hidden="true"
                                className="h-4 w-4 shrink-0"
                              />
                            ),
                          onSelect: () => {
                            if (handleCheckSelfAction(user.id)) return;
                            setPendingAction({
                              user,
                              type: "role",
                              next: role,
                            });
                          },
                        }))}
                    />
                  </div>
                </td>
              </tr>
            ))}
            {!loading && loadError && items.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-4">
                  <AdminErrorState
                    message="Không thể tải người dùng. Vui lòng thử lại."
                    onRetry={() => void load(meta.page)}
                  />
                </td>
              </tr>
            ) : null}
            {!loading && !loadError && items.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-6">
                  <AdminEmptyState title="Không tìm thấy người dùng." />
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
        <AdminPagination {...meta} disabled={loading} onPageChange={load} />
      </div>
      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={
          pendingAction?.type === "status"
            ? pendingAction.next === "blocked"
              ? "Khóa tài khoản này?"
              : "Mở khóa tài khoản này?"
            : "Xác nhận thay đổi vai trò?"
        }
        description={
          pendingAction?.type === "status"
            ? pendingAction.next === "blocked"
              ? "Tài khoản sẽ không thể đăng nhập hoặc sử dụng các chức năng yêu cầu phiên hợp lệ."
              : "Quyền truy cập tài khoản sẽ được khôi phục."
            : pendingAction?.next === "admin"
              ? "Người dùng này sẽ có quyền quản trị hệ thống."
              : "Vai trò và quyền truy cập của người dùng sẽ được thay đổi."
        }
        confirmText={
          pendingAction?.type === "status"
            ? pendingAction.next === "blocked"
              ? "Khóa tài khoản"
              : "Mở khóa"
            : "Đổi vai trò"
        }
        variant={
          pendingAction?.next === "blocked" || pendingAction?.next === "admin"
            ? "danger"
            : "default"
        }
        loading={Boolean(actionId)}
        onConfirm={confirmAction}
        onClose={() => {
          if (!actionId) setPendingAction(null);
        }}
      >
        {pendingAction ? (
          <ConfirmationSummary
            items={[
              {
                label: "Người dùng",
                value: `${pendingAction.user.fullName ?? "-"} · ${pendingAction.user.email}`,
              },
              ...(pendingAction.type === "role"
                ? [
                    {
                      label: "Vai trò hiện tại",
                      value: getRoleLabel(pendingAction.user.role.name),
                    },
                    {
                      label: "Vai trò mới",
                      value: getRoleLabel(pendingAction.next as UserRole),
                    },
                  ]
                : []),
            ]}
          />
        ) : null}
      </ConfirmDialog>
      <Toast message={message} type={toastType} />
    </div>
  );
}

function getRoleLabel(role: UserRole) {
  return role === "admin"
    ? "Quản trị viên"
    : role === "seller"
      ? "Người bán"
      : "Người dùng";
}
