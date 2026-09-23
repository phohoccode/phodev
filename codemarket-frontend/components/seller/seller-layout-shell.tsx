  "use client";

  import { useCallback, useEffect, useState, type ReactNode } from "react";
  import { usePathname } from "next/navigation";
  import {
    Boxes,
    CircleHelp,
    CreditCard,
    Home,
    Landmark,
    ReceiptText,
    RefreshCw,
    ShieldAlert,
    Store,
    UserRound,
    Wallet,
    Zap,
  } from "lucide-react";
  import {
    DashboardLayoutShell,
    type DashboardNavigationEntry,
    type DashboardNavigationItem,
  } from "@/components/layout/dashboard-layout-shell";
  import { VI } from "@/lib/i18n/vi";
  import { sellerApi } from "@/lib/seller";
import { getUserFacingErrorMessage } from "@/lib/api";
  import type { SellerProfile } from "@/types/seller";
  import { SellerApprovalNotice } from "./seller-approval-notice";
  import { Button } from "@/components/ui/button";
  import {
    SellerActionCountsProvider,
    useSellerActionCounts,
  } from "./seller-action-counts-context";
  import { formatActionBadgeCount } from "@/lib/admin-action-counts";
  import { ContactAdminDialog } from "@/components/support/contact-admin-dialog";

  const navItems: DashboardNavigationEntry[] = [
    { href: "/seller", label: VI.SELLER.OVERVIEW, icon: Home },
    { href: "/seller/products", label: VI.NAV.PRODUCTS, icon: Boxes },
    { href: "/seller/orders", label: VI.NAV.ORDERS, icon: ReceiptText },
    { href: "/seller/quick-replies", label: "Tin nhắn mẫu", icon: Zap },
    { href: "/seller/disputes", label: "Tranh chấp", icon: ShieldAlert },
    {
      id: "finance",
      label: "Tài chính",
      icon: Wallet,
      items: [
        { href: "/seller/wallet", label: "Ví & giao dịch", icon: Wallet },
        { href: "/seller/payouts", label: "Rút tiền", icon: CreditCard },
        { href: "/seller/payout-method", label: "Ngân hàng", icon: Landmark },
      ],
    },
    { href: "/seller/profile", label: VI.NAV.PROFILE, icon: UserRound },
  ];

  function SellerApprovedLayout({
    children,
    onOpenContact,
  }: {
    children: ReactNode;
    onOpenContact: () => void;
  }) {
    const { counts } = useSellerActionCounts();
    const badgeByHref: Partial<Record<string, number>> = counts
      ? {
          "/seller/products": counts.productsNeedAttention,
          "/seller/disputes": counts.disputes,
        }
      : {};
    const withBadge = (item: DashboardNavigationItem) => {
      const count = badgeByHref[item.href];
      return count && count > 0
        ? {
            ...item,
            badge: formatActionBadgeCount(count),
            badgeLabel: `${count} việc cần xử lý`,
          }
        : item;
    };
    const approvedNavItems: DashboardNavigationEntry[] = navItems.map((entry) => {
      if (!("items" in entry)) return "href" in entry ? withBadge(entry) : entry;

      return {
        ...entry,
        items: entry.items.map(withBadge),
      };
    });
    approvedNavItems.push({
      id: "contact-admin",
      label: "Liên hệ quản trị viên",
      icon: CircleHelp,
      onClick: onOpenContact,
    });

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
        navItems={approvedNavItems}
        highlightActiveRoute
        collapsible
        collapsePreferenceKey="seller-sidebar-collapsed"
      >
        {children}
      </DashboardLayoutShell>
    );
  }

  export function SellerLayoutShell({ children }: { children: ReactNode }) {
    const pathname = usePathname();
    const [profile, setProfile] = useState<SellerProfile | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [contactOpen, setContactOpen] = useState(false);

    const loadProfile = useCallback(async () => {
      setLoading(true);
      setError("");
      try {
        setProfile(await sellerApi.getProfile());
      } catch (loadError) {
        setProfile(null);
        setError(
          getUserFacingErrorMessage(
            loadError,
            "Không thể tải trạng thái người bán.",
          ),
        );
      } finally {
        setLoading(false);
      }
    }, []);

    useEffect(() => {
      void loadProfile();
    }, [loadProfile]);

    const approved = profile?.status === "approved";
    const profilePage = pathname === "/seller/profile";
    const visibleNavItems: DashboardNavigationEntry[] = approved
      ? navItems
      : [
          ...navItems.filter(
          (entry): entry is DashboardNavigationItem =>
            "href" in entry && entry.href === "/seller/profile",
          ),
          {
            id: "contact-admin",
            label: "Liên hệ quản trị viên",
            icon: CircleHelp,
            onClick: () => setContactOpen(true),
          },
        ];

    if (approved) {
      return (
        <SellerActionCountsProvider>
          <SellerApprovedLayout onOpenContact={() => setContactOpen(true)}>
            {children}
          </SellerApprovedLayout>
          <ContactAdminDialog
            open={contactOpen}
            onOpenChange={setContactOpen}
          />
        </SellerActionCountsProvider>
      );
    }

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
        navItems={visibleNavItems}
        highlightActiveRoute
        collapsible
        collapsePreferenceKey="seller-sidebar-collapsed"
      >
        {loading ? (
          <div className="neo-card bg-white p-6 font-black uppercase">
            Đang kiểm tra trạng thái người bán...
          </div>
        ) : error || !profile ? (
          <div className="neo-card bg-punch p-6">
            <h2 className="text-xl font-black uppercase">
              Không thể xác minh hồ sơ
            </h2>
            <p className="mt-2 font-semibold">
              {error || "Không tìm thấy hồ sơ người bán."}
            </p>
            <Button
              type="button"
              variant="secondary"
              className="mt-4"
              onClick={() => void loadProfile()}
            >
              <RefreshCw aria-hidden="true" className="h-4 w-4 shrink-0" />
              Thử lại
            </Button>
          </div>
        ) : (
          <>
            <SellerApprovalNotice
              status={profile.status}
              showProfileLink={!profilePage}
            />
            {profilePage ? children : null}
          </>
        )}
        <ContactAdminDialog open={contactOpen} onOpenChange={setContactOpen} />
      </DashboardLayoutShell>
    );
  }
