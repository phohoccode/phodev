"use client";

import Link from "next/link";
import {
  Bell,
  CircleHelp,
  ChevronDown,
  Code2,
  Compass,
  Download,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  ReceiptText,
  Search,
  Settings,
  Shield,
  ShoppingCart,
  Store,
  UserRound,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { buttonClassName } from "@/components/ui/button";
import {
  CART_CHANGED_EVENT,
  getCachedCart,
  getCartCount,
  getSharedCart,
} from "@/lib/cart-state";
import { chatApi } from "@/lib/chat";
import {
  CHAT_UNREAD_CHANGED_EVENT,
  type ChatUnreadChangedDetail,
} from "@/lib/chat-state";
import { cartApi } from "@/lib/commerce";
import { APP_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { Cart } from "@/types/order";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { useNotifications } from "@/components/notifications/notification-provider";
import { ContactAdminDialog } from "@/components/support/contact-admin-dialog";
import { QuickSearchDialog } from "@/components/search/quick-search-dialog";

const mainNav = [
  { href: "/", label: "Trang chủ" },
  { href: "/products", label: "Sản phẩm" },
];

const exploreLinks = [
  { href: "/top-sellers", label: "Bảng xếp hạng người bán" },
  { href: "/products?category=nextjs", label: "Next.js" },
  { href: "/products?category=ui-templates", label: "UI Kits" },
  { href: "/become-seller", label: "Trở thành người bán" },
];

const hideHeaderOnPaths = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
];

export function Header() {
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const { unreadCount } = useNotifications();
  const [loggingOut, setLoggingOut] = useState(false);
  const [exploreOpen, setExploreOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const [chatUnreadCount, setChatUnreadCount] = useState(0);
  const exploreRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    function closeOnOutsideClick(event: MouseEvent) {
      const target = event.target as Node;
      if (!exploreRef.current?.contains(target)) setExploreOpen(false);
      if (!accountRef.current?.contains(target)) setAccountOpen(false);
    }

    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, []);

  useEffect(() => {
    let active = true;

    async function loadCartCount() {
      if (loading) return;
      if (!user) {
        setCartCount(0);
        return;
      }

      const cachedCart = getCachedCart();
      if (cachedCart !== undefined) {
        setCartCount(getCartCount(cachedCart));
        return;
      }

      try {
        const cart = await getSharedCart(cartApi.getCart);
        if (active) setCartCount(getCartCount(cart));
      } catch {
        if (active) setCartCount(0);
      }
    }

    function sync(event: Event) {
      const cart = (event as CustomEvent<Cart | null>).detail ?? null;
      setCartCount(getCartCount(cart));
    }

    void loadCartCount();
    window.addEventListener(CART_CHANGED_EVENT, sync);
    return () => {
      active = false;
      window.removeEventListener(CART_CHANGED_EVENT, sync);
    };
  }, [loading, user?.id]);

  useEffect(() => {
    let active = true;

    async function loadChatUnread() {
      if (loading) return;
      if (!user) {
        setChatUnreadCount(0);
        return;
      }

      try {
        const unread = await chatApi.getUnreadCount();
        if (!active) return;
        setChatUnreadCount(unread.unreadConversationsCount);
      } catch {
        if (active) setChatUnreadCount(0);
      }
    }

    function sync(event: Event) {
      const detail = (event as CustomEvent<ChatUnreadChangedDetail>).detail;
      if (typeof detail?.unreadConversationsCount === "number") {
        setChatUnreadCount(detail.unreadConversationsCount);
        return;
      }

      void loadChatUnread();
    }

    void loadChatUnread();
    window.addEventListener(CHAT_UNREAD_CHANGED_EVENT, sync);
    return () => {
      active = false;
      window.removeEventListener(CHAT_UNREAD_CHANGED_EVENT, sync);
    };
  }, [loading, user?.id]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
      setAccountOpen(false);
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const displayName =
    user?.fullName ??
    user?.username ??
    user?.email?.split("@")[0] ??
    "Tài khoản";

  return (
    <>
      <header className="sticky top-0 z-40 border-b-2 border-black bg-paper">
        <div className="mx-auto flex h-16 max-w-[90rem] min-w-0 items-center gap-3 px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="flex min-w-fit items-center gap-2 text-base font-black uppercase text-black sm:text-lg"
          >
            <span className="grid h-10 w-10 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
              <Code2 aria-hidden="true" className="h-5 w-5" />
            </span>
            <span className="hidden xs:inline sm:inline">{APP_NAME}</span>
          </Link>

          <nav className="hidden items-center gap-2 lg:flex">
            {mainNav.map((item) => (
              <HeaderLink key={item.href} href={item.href}>
                {item.label}
              </HeaderLink>
            ))}

            <div ref={exploreRef} className="relative">
              <button
                type="button"
                className="inline-flex h-10 items-center gap-1 border-2 border-transparent px-3 text-sm font-black uppercase transition hover:border-black hover:bg-paper hover:shadow-brutal-sm"
                onClick={() => setExploreOpen((current) => !current)}
                aria-expanded={exploreOpen}
              >
                Khám phá
                <ChevronDown aria-hidden="true" className="h-4 w-4" />
              </button>
              {exploreOpen ? (
                <DropdownPanel align="left">
                  {exploreLinks.map((item) => (
                    <DropdownLink
                      key={item.href}
                      href={item.href}
                      onClick={() => setExploreOpen(false)}
                    >
                      <Compass aria-hidden="true" className="h-4 w-4 shrink-0" />
                      {item.label}
                    </DropdownLink>
                  ))}
                </DropdownPanel>
              ) : null}
            </div>
          </nav>

          <div className="ml-auto flex min-w-0 items-center gap-2.5">
            <IconButton
              label="Tìm kiếm"
              title="Tìm kiếm"
              onClick={() => setSearchOpen(true)}
            >
              <Search aria-hidden="true" className="h-5 w-5" />
            </IconButton>
            {user ? (
              <div className="sm:block hidden">
                <IconLink
                  href="/messages"
                  label="Tin nhắn"
                  badgeCount={chatUnreadCount}
                >
                  <MessageCircle aria-hidden="true" className="h-5 w-5" />
                </IconLink>
              </div>
            ) : null}
            {user ? <NotificationBell className="hidden md:block" /> : null}
            <IconLink
              href="/cart"
              label="Giỏ hàng"
              tone="yellow"
              badgeCount={cartCount}
            >
              <ShoppingCart aria-hidden="true" className="h-5 w-5" />
            </IconLink>

            {!loading && !user ? (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className={buttonClassName("secondary", "h-10 px-3")}
                >
                  <UserRound aria-hidden="true" className="h-4 w-4" />
                  <span className="hidden sm:inline">Đăng nhập</span>
                </Link>
                <Link
                  href="/register"
                  className={buttonClassName(
                    "pink",
                    "hidden h-10 lg:inline-flex",
                  )}
                >
                  Đăng ký
                </Link>
              </div>
            ) : null}

            {!loading && user ? (
              <div ref={accountRef} className="relative min-w-0">
                <button
                  type="button"
                  className={cn(
                    "flex h-11 max-w-[min(150px,calc(100vw-12rem))] min-w-0 items-center justify-center gap-2 border-2 border-black bg-surface px-4 text-center text-sm font-bold uppercase leading-none text-black shadow-[3px_3px_0_#000] transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-paper hover:shadow-brutal focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-acid focus-visible:ring-offset-2 focus-visible:ring-offset-canvas active:translate-x-0.5 active:translate-y-0.5 active:shadow-brutal-sm sm:max-w-[220px]",
                  )}
                  onClick={() => setAccountOpen((current) => !current)}
                  aria-expanded={accountOpen}
                >
                  <UserRound aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 truncate leading-none">
                    {displayName}
                  </span>
                  <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0" />
                </button>

                {accountOpen ? (
                  <DropdownPanel align="right">
                    <DropdownLink
                      href="/dashboard"
                      onClick={() => setAccountOpen(false)}
                    >
                      <LayoutDashboard aria-hidden="true" className="h-4 w-4" />
                      Tài khoản
                    </DropdownLink>
                    <DropdownLink
                      href="/dashboard/purchases"
                      onClick={() => setAccountOpen(false)}
                    >
                      <ReceiptText aria-hidden="true" className="h-4 w-4" />
                      Đơn mua
                    </DropdownLink>
                    <DropdownLink
                      href="/dashboard/settings/notifications"
                      onClick={() => setAccountOpen(false)}
                    >
                      <Settings aria-hidden="true" className="h-4 w-4" />
                      Cài đặt thông báo
                    </DropdownLink>
                    <DropdownLink
                      href="/notifications"
                      onClick={() => setAccountOpen(false)}
                      className="md:hidden"
                      badgeCount={unreadCount}
                    >
                      <Bell aria-hidden="true" className="h-4 w-4" />
                      Thông báo
                    </DropdownLink>
                    <DropdownLink
                      href="/dashboard/downloads"
                      onClick={() => setAccountOpen(false)}
                    >
                      <Download aria-hidden="true" className="h-4 w-4" />
                      Tải xuống
                    </DropdownLink>
                    <DropdownLink
                      href="/messages"
                      onClick={() => setAccountOpen(false)}
                    >
                      <MessageCircle aria-hidden="true" className="h-4 w-4" />
                      Tin nhắn
                    </DropdownLink>
                    <button
                      type="button"
                      className="flex w-full min-w-0 items-center gap-2 border-2 border-black bg-paper px-3 py-2 text-left text-sm font-black uppercase leading-tight shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-surface"
                      onClick={() => {
                        setAccountOpen(false);
                        setContactOpen(true);
                      }}
                    >
                      <CircleHelp aria-hidden="true" className="h-4 w-4" />
                      Liên hệ quản trị viên
                    </button>
                    <DropdownLink
                      href={
                        user.hasSellerProfile ? "/seller" : "/become-seller"
                      }
                      onClick={() => setAccountOpen(false)}
                    >
                      <Store aria-hidden="true" className="h-4 w-4" />
                      {user.hasSellerProfile
                        ? "Trang người bán"
                        : "Trở thành người bán"}
                    </DropdownLink>
                    {user.role.name === "admin" ? (
                      <DropdownLink
                        href="/admin"
                        onClick={() => setAccountOpen(false)}
                      >
                        <Shield aria-hidden="true" className="h-4 w-4" />
                        Quản trị
                      </DropdownLink>
                    ) : null}
                    <button
                      type="button"
                      className="flex w-full min-w-0 items-center gap-2 border-2 border-black bg-surface px-3 py-2 text-left text-sm font-black uppercase leading-tight shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-punch disabled:cursor-not-allowed disabled:opacity-60"
                      onClick={handleLogout}
                      disabled={loggingOut}
                    >
                      <LogOut aria-hidden="true" className="h-4 w-4" />
                      {loggingOut ? "Đang đăng xuất..." : "Đăng xuất"}
                    </button>
                  </DropdownPanel>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        {!hideHeaderOnPaths.includes(pathname) && (
          <div className="border-t-2 border-black bg-white px-4 py-2 lg:hidden">
            <div className="mx-auto flex max-w-[90rem] items-center gap-2 overflow-x-auto">
              {mainNav.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="min-w-fit border-2 border-black bg-paper px-3 py-1.5 text-xs font-black uppercase shadow-brutal-sm"
                >
                  {item.label}
                </Link>
              ))}
              <Link
                href="/categories/nextjs"
                className="min-w-fit border-2 border-black bg-paper px-3 py-1.5 text-xs font-black uppercase shadow-brutal-sm"
              >
                Next.js
              </Link>
              <Link
                href="/categories/ui-templates"
                className="min-w-fit border-2 border-black bg-acid px-3 py-1.5 text-xs font-black uppercase shadow-brutal-sm"
              >
                UI Kits
              </Link>
            </div>
          </div>
        )}
      </header>
      <ContactAdminDialog open={contactOpen} onOpenChange={setContactOpen} />
      <QuickSearchDialog
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
      />
    </>
  );
}

function HeaderLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="border-2 border-transparent px-3 py-2 text-sm font-black uppercase transition hover:border-black hover:bg-paper hover:shadow-brutal-sm"
    >
      {children}
    </Link>
  );
}

function IconLink({
  href,
  label,
  tone = "blue",
  badgeCount = 0,
  children,
}: {
  href: string;
  label: string;
  tone?: "blue" | "yellow";
  badgeCount?: number;
  children: React.ReactNode;
}) {
  const badgeLabel = badgeCount > 99 ? "99+" : String(badgeCount);

  return (
    <Link
      href={href}
      className={cn(
        "relative flex h-11 w-11 shrink-0 items-center justify-center border-2 border-black bg-white shadow-[3px_3px_0_#000] transition hover:-translate-x-0.5 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-acid focus-visible:ring-offset-2 focus-visible:ring-offset-canvas active:translate-x-0.5 active:translate-y-0.5 active:shadow-brutal-sm",
        tone === "yellow" ? "hover:bg-acid" : "hover:bg-paper",
      )}
      aria-label={label}
      title={label}
    >
      {children}
      {badgeCount > 0 ? (
        <span
          className="absolute -right-2 -top-2 grid min-h-5 min-w-5 place-items-center border-2 border-black bg-punch px-1 text-[10px] font-black leading-none text-black shadow-[2px_2px_0_#000]"
          aria-label={`${badgeLabel} sản phẩm trong giỏ`}
        >
          {badgeLabel}
        </span>
      ) : null}
    </Link>
  );
}

function IconButton({
  label,
  title,
  tone = "blue",
  children,
  onClick,
}: {
  label: string;
  title?: string;
  tone?: "blue" | "yellow";
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={cn(
        "relative flex h-11 w-11 shrink-0 items-center justify-center border-2 border-black bg-white shadow-[3px_3px_0_#000] transition hover:-translate-x-0.5 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-acid focus-visible:ring-offset-2 focus-visible:ring-offset-canvas active:translate-x-0.5 active:translate-y-0.5 active:shadow-brutal-sm",
        tone === "yellow" ? "hover:bg-acid" : "hover:bg-paper",
      )}
      aria-label={label}
      title={title}
      aria-haspopup="dialog"
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function DropdownPanel({
  align,
  children,
}: {
  align: "left" | "right";
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "absolute top-12 z-50 grid min-w-56 max-w-[calc(100vw-2rem)] gap-2 border-2 border-black bg-white p-2 shadow-brutal",
        align === "right" ? "right-0" : "left-0",
      )}
    >
      {children}
    </div>
  );
}

function DropdownLink({
  href,
  onClick,
  className,
  badgeCount,
  children,
}: {
  href: string;
  onClick?: () => void;
  className?: string;
  badgeCount?: number | null;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={cn(
        "flex min-w-0 items-center gap-2 border-2 border-black bg-paper px-3 py-2 text-sm font-black uppercase leading-tight shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-surface",
        className,
      )}
    >
      {children}
      {badgeCount != null && badgeCount > 0 ? (
        <span
          className="ml-auto inline-flex min-w-5 items-center justify-center border-2 border-black bg-punch px-1 text-[10px] font-black leading-none shadow-[2px_2px_0_#000]"
          aria-label={`${badgeCount > 99 ? "99+" : badgeCount} thông báo chưa đọc`}
        >
          {badgeCount > 99 ? "99+" : badgeCount}
        </span>
      ) : null}
    </Link>
  );
}
