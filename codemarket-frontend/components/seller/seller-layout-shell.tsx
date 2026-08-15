"use client";

import type { ReactNode } from "react";
import {
  BarChart3,
  Boxes,
  CreditCard,
  Home,
  Landmark,
  ReceiptText,
  ShieldAlert,
  Store,
  UserRound,
  Wallet,
  Zap,
} from "lucide-react";
import {
  DashboardLayoutShell,
  type DashboardNavigationItem,
} from "@/components/layout/dashboard-layout-shell";
import { VI } from "@/lib/i18n/vi";

const navItems = [
  { href: "/seller", label: VI.SELLER.OVERVIEW, icon: Home },
  { href: "/seller/products", label: VI.NAV.PRODUCTS, icon: Boxes },
  { href: "/seller/orders", label: VI.NAV.ORDERS, icon: ReceiptText },
  { href: "/seller/quick-replies", label: "Tin nhắn mẫu", icon: Zap },
  { href: "/seller/disputes", label: "Tranh chấp", icon: ShieldAlert },
  { href: "/seller/revenue", label: VI.NAV.REVENUE, icon: BarChart3 },
  { href: "/seller/wallet", label: "Ví người bán", icon: Wallet },
  { href: "/seller/payouts", label: "Rút tiền", icon: CreditCard },
  { href: "/seller/payout-method", label: "Ngân hàng", icon: Landmark },
  { href: "/seller/profile", label: VI.NAV.PROFILE, icon: UserRound },
] satisfies DashboardNavigationItem[];

export function SellerLayoutShell({ children }: { children: ReactNode }) {
  return (
    <DashboardLayoutShell
      drawerId="seller-mobile-sidebar"
      triggerLabel="Người bán"
      title="Trang người bán"
      subtitle={VI.NAV.DASHBOARD}
      icon={Store}
      navigationLabel="Menu người bán"
      openMenuLabel="Mở menu người bán"
      closeMenuLabel="Đóng menu người bán"
      navItems={navItems}
      highlightActiveRoute
    >
      {children}
    </DashboardLayoutShell>
  );
}
