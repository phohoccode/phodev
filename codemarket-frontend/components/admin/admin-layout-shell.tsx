"use client";

import type { ReactNode } from "react";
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
  Shield,
  Users,
} from "lucide-react";
import {
  DashboardLayoutShell,
  type DashboardNavigationItem,
} from "@/components/layout/dashboard-layout-shell";
import {
  AdminActionCountsProvider,
  useAdminActionCounts,
} from "@/components/admin/admin-action-counts-context";
import { formatAdminBadgeCount } from "@/lib/admin-action-counts";
import { VI } from "@/lib/i18n/vi";

const baseNavItems = [
  { href: "/admin", label: VI.SELLER.OVERVIEW, icon: Shield },
  { href: "/admin/users", label: VI.ADMIN.MANAGE_USERS, icon: Users },
  { href: "/admin/products", label: VI.ADMIN.MANAGE_PRODUCTS, icon: Boxes },
  {
    href: "/admin/categories",
    label: VI.ADMIN.MANAGE_CATEGORIES,
    icon: FolderTree,
  },
  { href: "/admin/orders", label: VI.ADMIN.MANAGE_ORDERS, icon: ReceiptText },
  {
    href: "/admin/reviews",
    label: VI.ADMIN.MANAGE_REVIEWS,
    icon: MessageSquare,
  },
  { href: "/admin/reports", label: "Báo cáo Sản Phẩm", icon: Flag },
  {
    href: "/admin/chat-reports",
    label: "Báo cáo Chat",
    icon: MessageSquareWarning,
  },
  { href: "/admin/disputes", label: "Tranh chấp", icon: MessageSquareWarning },
  {
    href: "/admin/seller-transactions",
    label: "Duyệt giao dịch",
    icon: HandCoins,
  },
  { href: "/admin/payouts", label: "Yêu cầu rút tiền", icon: CreditCard },
  { href: "/admin/announcements", label: "Thông báo", icon: Megaphone },
  { href: "/admin/audit-logs", label: "Nhật ký hệ thống", icon: ListChecks },
] satisfies DashboardNavigationItem[];

function AdminLayoutContent({ children }: { children: ReactNode }) {
  const { counts } = useAdminActionCounts();
  const badgeByHref: Partial<Record<string, number>> = counts
    ? {
        "/admin/products": counts.pendingProducts,
        "/admin/reports": counts.productReports,
        "/admin/chat-reports": counts.chatReports,
        "/admin/disputes": counts.disputes,
        "/admin/payouts": counts.payouts.totalActionable,
      }
    : {};
  const navItems = baseNavItems.map((item) => {
    const count = badgeByHref[item.href];
    return count && count > 0
      ? {
          ...item,
          badge: formatAdminBadgeCount(count),
          badgeLabel: `${count} việc cần xử lý`,
        }
      : item;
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
    >
      {children}
    </DashboardLayoutShell>
  );
}

export function AdminLayoutShell({ children }: { children: ReactNode }) {
  return (
    <AdminActionCountsProvider>
      <AdminLayoutContent>{children}</AdminLayoutContent>
    </AdminActionCountsProvider>
  );
}
