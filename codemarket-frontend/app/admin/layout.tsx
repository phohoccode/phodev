import Link from "next/link";
import type { Metadata } from "next";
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
import { AuthGate } from "@/components/auth/auth-gate";
import { VI } from "@/lib/i18n/vi";
import { noIndexMetadata } from "@/lib/seo";

export const metadata: Metadata = noIndexMetadata("Quản trị");

const navItems = [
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
  { href: "/admin/chat-reports", label: "Báo cáo Chat", icon: MessageSquareWarning },
  { href: "/admin/disputes", label: "Tranh chấp", icon: MessageSquareWarning },
  { href: "/admin/seller-transactions", label: "Duyệt tiền", icon: HandCoins },
  { href: "/admin/payouts", label: "Payout", icon: CreditCard },
  { href: "/admin/announcements", label: "Thông báo", icon: Megaphone },
  { href: "/admin/audit-logs", label: "Nhật ký hệ thống", icon: ListChecks },
];

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGate allowedRoles={["admin"]}>
      <div className="mx-auto grid max-w-[90rem] gap-4 px-3 py-4 sm:gap-6 sm:px-6 sm:py-6 lg:grid-cols-[260px_1fr] lg:px-8 lg:py-8">
        <aside className="neo-card h-fit bg-white p-4 lg:sticky lg:top-24">
          <div className="flex items-center gap-3 border-b-2 border-black pb-4">
            <span className="grid h-11 w-11 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
              <Shield className="h-5 w-5" />
            </span>
            <div>
              <p className="text-base font-black uppercase text-black">
                {VI.ADMIN.ADMIN_DASHBOARD}
              </p>
              <p className="text-xs font-bold uppercase text-muted">
                Bảng điều khiển
              </p>
            </div>
          </div>
          <nav className="mt-4 grid gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center gap-2 border-2 border-black bg-paper px-3 py-2 text-sm font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-surface"
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </aside>
        <section className="min-w-0">{children}</section>
      </div>
    </AuthGate>
  );
}
