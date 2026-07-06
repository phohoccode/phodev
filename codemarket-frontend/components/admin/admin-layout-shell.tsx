"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Boxes,
  CreditCard,
  Flag,
  FolderTree,
  HandCoins,
  ListChecks,
  Menu,
  Megaphone,
  MessageSquare,
  MessageSquareWarning,
  ReceiptText,
  Shield,
  Users,
  X,
} from "lucide-react";
import { VI } from "@/lib/i18n/vi";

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
];

const drawerId = "admin-mobile-sidebar";

function focusableElements(container: HTMLElement) {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((element) => !element.hasAttribute("disabled"));
}

export function AdminLayoutShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const drawerRef = useRef<HTMLElement | null>(null);
  const openButtonRef = useRef<HTMLButtonElement | null>(null);
  const drawerInteractive = open || isDesktop;

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const syncDesktopState = () => {
      setIsDesktop(media.matches);
      if (media.matches) setOpen(false);
    };

    syncDesktopState();
    media.addEventListener("change", syncDesktopState);

    return () => {
      media.removeEventListener("change", syncDesktopState);
    };
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const drawer = drawerRef.current;
    const firstFocusable = drawer ? focusableElements(drawer)[0] : null;
    firstFocusable?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        openButtonRef.current?.focus();
        return;
      }

      if (event.key !== "Tab" || !drawerRef.current) return;

      const items = focusableElements(drawerRef.current);
      if (items.length === 0) return;

      const first = items[0];
      const last = items[items.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div className="mx-auto grid max-w-[90rem] gap-4 px-3 py-4 sm:gap-6 sm:px-6 sm:py-6 lg:grid-cols-[260px_1fr] lg:px-8 lg:py-8">
      <div className="lg:hidden">
        <button
          ref={openButtonRef}
          type="button"
          aria-controls={drawerId}
          aria-expanded={open}
          aria-label="Mở menu quản trị"
          onClick={() => setOpen(true)}
          className="inline-flex h-11 items-center justify-center gap-2 border-2 border-black bg-acid px-4 text-sm font-black uppercase shadow-[3px_3px_0_#000] transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-white focus:outline-none focus:ring-4 focus:ring-acid"
        >
          <Menu aria-hidden="true" className="h-5 w-5" />
          Quản trị
        </button>
      </div>

      {open ? (
        <button
          type="button"
          aria-label="Đóng menu quản trị"
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setOpen(false)}
        />
      ) : null}

      <aside
        id={drawerId}
        ref={drawerRef}
        aria-label="Menu quản trị"
        aria-hidden={!drawerInteractive}
        className={`neo-card fixed left-3 top-3 z-50 max-h-[calc(100dvh-1.5rem)] w-[min(20rem,calc(100vw-1.5rem))] overflow-y-auto bg-white p-4 transition-transform duration-200 ease-out lg:sticky lg:top-24 lg:z-auto lg:h-fit lg:max-h-[calc(100vh-7rem)] lg:w-auto lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-[calc(100%+1.5rem)]"
        }`}
      >
        <div className="flex items-center justify-between gap-3 border-b-2 border-black pb-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
              <Shield className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-black uppercase text-black">
                {VI.ADMIN.ADMIN_DASHBOARD}
              </p>
              <p className="text-xs font-bold uppercase text-muted">
                Bảng điều khiển
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng menu quản trị"
            className="grid h-10 w-10 shrink-0 place-items-center border-2 border-black bg-white shadow-brutal-sm transition hover:bg-acid focus:outline-none focus:ring-4 focus:ring-acid lg:hidden"
            onClick={() => setOpen(false)}
            tabIndex={drawerInteractive ? undefined : -1}
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
        <nav className="mt-4 grid gap-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                tabIndex={drawerInteractive ? undefined : -1}
                className="flex items-center gap-2 border-2 border-black bg-paper px-3 py-2 text-sm font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-surface focus:outline-none focus:ring-4 focus:ring-acid"
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="min-w-0 truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      <section className="min-w-0 lg:col-start-2">{children}</section>
    </div>
  );
}
