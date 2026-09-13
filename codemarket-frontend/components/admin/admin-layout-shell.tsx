"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Boxes,
  CreditCard,
  Flag,
  FolderTree,
  HandCoins,
  ListChecks,
  Megaphone,
  MessageSquare,
  MessageSquareWarning,
  ReceiptText,
  RotateCcw,
  Shield,
  Settings,
  Store,
  Users,
  AlertTriangle,
} from "lucide-react";
import {
  DashboardLayoutShell,
  type DashboardNavigationEntry,
  type DashboardNavigationItem,
} from "@/components/layout/dashboard-layout-shell";
import {
  AdminActionCountsProvider,
  useAdminActionCounts,
} from "@/components/admin/admin-action-counts-context";
import {
  AdminMaintenanceProvider,
  useAdminMaintenance,
} from "@/components/admin/admin-maintenance-context";
import { formatAdminBadgeCount } from "@/lib/admin-action-counts";
import { VI } from "@/lib/i18n/vi";
import {
  getMaintenanceModeBannerLabel,
  getMaintenanceModeLabel,
} from "@/lib/maintenance-labels";

const baseNavItems: DashboardNavigationEntry[] = [
  { href: "/admin", label: VI.SELLER.OVERVIEW, icon: Shield },
  {
    id: "accounts",
    label: "Tài khoản",
    icon: Users,
    items: [
      { href: "/admin/users", label: "Người dùng", icon: Users },
      { href: "/admin/sellers", label: "Người bán", icon: Store },
    ],
  },
  {
    id: "catalog",
    label: "Sản phẩm",
    icon: Boxes,
    items: [
      { href: "/admin/products", label: "Sản phẩm", icon: Boxes },
      { href: "/admin/categories", label: "Danh mục", icon: FolderTree },
    ],
  },
  {
    id: "orders-and-cases",
    label: "Giao dịch",
    icon: ReceiptText,
    items: [
      { href: "/admin/orders", label: "Đơn hàng", icon: ReceiptText },
      { href: "/admin/refunds", label: "Hoàn tiền", icon: RotateCcw },
      {
        href: "/admin/disputes",
        label: "Tranh chấp",
        icon: AlertTriangle,
      },
    ],
  },
  {
    id: "moderation",
    label: "Kiểm duyệt",
    icon: Flag,
    items: [
      { href: "/admin/reviews", label: "Đánh giá", icon: MessageSquare },
      { href: "/admin/reports", label: "Báo cáo sản phẩm", icon: Flag },
      {
        href: "/admin/chat-reports",
        label: "Báo cáo chat",
        icon: MessageSquareWarning,
      },
    ],
  },
  {
    id: "finance",
    label: "Tài chính người bán",
    icon: CreditCard,
    items: [
      {
        href: "/admin/seller-transactions",
        label: "Giao dịch",
        icon: HandCoins,
      },
      { href: "/admin/payouts", label: "Rút tiền", icon: CreditCard },
    ],
  },
  {
    id: "operations",
    label: "Vận hành",
    icon: Settings,
    items: [
      { href: "/admin/messenger", label: "Hỗ trợ Messenger", icon: MessageSquare },
      { href: "/admin/system", label: "Hệ thống", icon: Settings },
      { href: "/admin/announcements", label: "Thông báo", icon: Megaphone },
      { href: "/admin/audit-logs", label: "Nhật ký", icon: ListChecks },
    ],
  },
];

function AdminLayoutContent({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { counts } = useAdminActionCounts();
  const { status: maintenanceStatus } = useAdminMaintenance();
  const badgeByHref: Partial<Record<string, number>> = counts
    ? {
        "/admin/sellers": counts.sellersPending,
        "/admin/products": counts.pendingProducts,
        "/admin/refunds": counts.refundsActionable,
        "/admin/seller-transactions": counts.sellerTransactionsActionable,
        "/admin/reports": counts.productReports,
        "/admin/chat-reports": counts.chatReports,
        "/admin/disputes": counts.disputes,
        "/admin/payouts": counts.payouts.totalActionable,
        "/admin/messenger": counts.messengerConversationsActionable,
      }
    : {};
  const withBadge = (item: DashboardNavigationItem) => {
    const count = badgeByHref[item.href];
    return count && count > 0
      ? {
          ...item,
          badge: formatAdminBadgeCount(count),
          badgeLabel: `${count} việc cần xử lý`,
        }
      : item;
  };
  const groupCountById: Partial<Record<string, number>> = counts
    ? {
        accounts: counts.sellersPending,
        catalog: counts.pendingProducts,
        "orders-and-cases": counts.refundsActionable + counts.disputes,
        moderation: counts.productReports + counts.chatReports,
        finance:
          counts.sellerTransactionsActionable + counts.payouts.totalActionable,
        operations: counts.messengerConversationsActionable,
      }
    : {};
  const navItems = baseNavItems.map((entry) => {
    if (!("items" in entry)) return "href" in entry ? withBadge(entry) : entry;

    const count = groupCountById[entry.id];
    return {
      ...entry,
      items: entry.items.map(withBadge),
      ...(count && count > 0
        ? {
            badge: formatAdminBadgeCount(count),
            badgeLabel: `${count} việc cần xử lý trong nhóm ${entry.label}`,
          }
        : {}),
    };
  });

  return (
    <DashboardLayoutShell
      drawerId="admin-mobile-sidebar"
      triggerLabel="Quản trị"
      title={VI.ADMIN.ADMIN_DASHBOARD}
      subtitle="Bảng điều khiển"
      icon={Shield}
      navigationLabel="Menu quản trị"
      openMenuLabel="Mở menu quản trị"
      closeMenuLabel="Đóng menu quản trị"
      navItems={navItems}
      highlightActiveRoute
      collapsible
      collapsePreferenceKey="admin-sidebar-collapsed"
      wideContent={pathname === "/admin/messenger"}
    >
      {maintenanceStatus && maintenanceStatus.configuredMode !== "OFF" ? (
        <Link
          href="/admin/system"
          className="mb-6 flex items-center gap-3 border-2 border-black bg-punch p-4 text-sm font-black uppercase text-black shadow-brutal transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-brutal-lg focus:outline-none focus:ring-4 focus:ring-acid"
        >
          {maintenanceStatus.active
            ? getMaintenanceModeBannerLabel(maintenanceStatus.mode)
            : maintenanceStatus.state === "SCHEDULE_EXPIRED"
              ? `Lịch ${getMaintenanceModeLabel(maintenanceStatus.configuredMode).toLocaleLowerCase("vi-VN")} đã kết thúc`
              : `Đã lên lịch: ${getMaintenanceModeLabel(maintenanceStatus.configuredMode)}`}
        </Link>
      ) : null}
      {children}
    </DashboardLayoutShell>
  );
}

export function AdminLayoutShell({ children }: { children: ReactNode }) {
  return (
    <AdminMaintenanceProvider>
      <AdminActionCountsProvider>
        <AdminLayoutContent>{children}</AdminLayoutContent>
      </AdminActionCountsProvider>
    </AdminMaintenanceProvider>
  );
}
