import Link from "next/link";
import type { Metadata } from "next";
import {
  BarChart3,
  Boxes,
  CreditCard,
  Home,
  Landmark,
  MessageCircle,
  Zap,
  ReceiptText,
  Store,
  UserRound,
  Wallet,
  ShieldAlert,
} from "lucide-react";
import { AuthGate } from "@/components/auth/auth-gate";
import { VI } from "@/lib/i18n/vi";
import { noIndexMetadata } from "@/lib/seo";

export const metadata: Metadata = noIndexMetadata("Trung tâm người bán");

const navItems = [
  { href: "/seller", label: VI.SELLER.OVERVIEW, icon: Home },
  { href: "/seller/products", label: VI.NAV.PRODUCTS, icon: Boxes },
  { href: "/seller/orders", label: VI.NAV.ORDERS, icon: ReceiptText },
  { href: "/seller/messages", label: "Tin nhắn", icon: MessageCircle },
  { href: "/seller/quick-replies", label: "Tin nhắn mẫu", icon: Zap },
  { href: "/seller/disputes", label: "Tranh chấp", icon: ShieldAlert },
  { href: "/seller/revenue", label: VI.NAV.REVENUE, icon: BarChart3 },
  { href: "/seller/wallet", label: "Ví người bán", icon: Wallet },
  { href: "/seller/payouts", label: "Rút tiền", icon: CreditCard },
  { href: "/seller/payout-method", label: "Ngân hàng", icon: Landmark },
  { href: "/seller/profile", label: VI.NAV.PROFILE, icon: UserRound },
];

export default function SellerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGate requireSellerProfile>
      <div className="mx-auto grid max-w-[90rem] gap-4 px-3 py-4 sm:gap-6 sm:px-6 sm:py-6 lg:grid-cols-[260px_1fr] lg:px-8 lg:py-8">
        <aside className="neo-card h-fit bg-white p-4 lg:sticky lg:top-24">
          <div className="flex items-center gap-3 border-b-2 border-black pb-4">
            <span className="grid h-11 w-11 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
              <Store className="h-5 w-5" />
            </span>
            <div>
              <p className="text-base font-black uppercase text-black">
                Trang người bán
              </p>
              <p className="text-xs font-bold uppercase text-muted">
                {VI.NAV.DASHBOARD}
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
