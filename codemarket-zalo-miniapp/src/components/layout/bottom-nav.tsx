import { useEffect, useSyncExternalStore } from "react";
import { BottomNavigation, Icon } from "zmp-ui";
import { useLocation } from "zmp-ui";
import { ROUTES } from "@/constants/routes";
import {
  getCachedCart,
  getCartCount,
  refreshCart,
  subscribeCart,
} from "@/services/cart";
import { useMiniAppAuth } from "@/services/auth";

type IconName = keyof typeof import("zmp-ui/icon").IconString;

const tabs = [
  {
    key: ROUTES.home,
    label: "Trang chủ",
    icon: "zi-home",
    activeIcon: "zi-home",
  },
  {
    key: ROUTES.products,
    label: "Sản phẩm",
    icon: "zi-search",
    activeIcon: "zi-search",
  },
  {
    key: ROUTES.cart,
    label: "Giỏ hàng",
    icon: "zi-more-grid",
    activeIcon: "zi-more-grid-solid",
  },
  {
    key: ROUTES.orders,
    label: "Đơn mua",
    icon: "zi-list-1",
    activeIcon: "zi-list-1",
  },
  {
    key: ROUTES.profile,
    label: "Tài khoản",
    icon: "zi-user",
    activeIcon: "zi-user-solid",
  },
] as const;

function CartNavIcon({ icon, count }: { icon: IconName; count: number }) {
  return (
    <span className="relative inline-flex z-10">
      <Icon icon={icon} />
      {count > 0 ? (
        <span className="pointer-events-none absolute -right-2.5 -top-2 min-w-4 rounded-full bg-danger px-1 py-px text-mini-caption font-semibold leading-[14px] text-white">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </span>
  );
}

function activeTab(pathname: string): string | undefined {
  if (pathname.startsWith("/sellers")) return undefined;
  if (pathname.startsWith("/products")) return ROUTES.products;
  if (pathname.startsWith("/cart")) return ROUTES.cart;
  if (pathname.startsWith("/orders")) return ROUTES.orders;
  if (pathname.startsWith("/refunds") || pathname.startsWith("/disputes"))
    return ROUTES.orders;
  if (pathname.startsWith("/profile")) return ROUTES.profile;
  return ROUTES.home;
}

export function BottomNav() {
  const { pathname } = useLocation();
  const { state } = useMiniAppAuth();
  const neutral = pathname.startsWith("/sellers");
  const cart = useSyncExternalStore(
    subscribeCart,
    getCachedCart,
    getCachedCart,
  );
  const count = getCartCount(cart);
  useEffect(() => {
    if (state === "AUTHENTICATED" && !getCachedCart())
      refreshCart().catch(() => undefined);
  }, [state]);
  return (
    <BottomNavigation
      activeKey={activeTab(pathname)}
      fixed
      zIndex={20}
      className={`mini-app-bottom-nav${neutral ? " mini-app-bottom-nav-neutral" : ""}`}
    >
      {tabs.map((tab) => (
        <BottomNavigation.Item
          key={tab.key}
          itemKey={tab.key}
          label={tab.label}
          linkTo={tab.key}
          activeIcon={
            tab.key === ROUTES.cart ? (
              <CartNavIcon icon={tab.activeIcon} count={count} />
            ) : (
              <Icon icon={tab.activeIcon} />
            )
          }
          icon={
            tab.key === ROUTES.cart ? (
              <CartNavIcon icon={tab.icon} count={count} />
            ) : (
              <Icon icon={tab.icon} />
            )
          }
        />
      ))}
    </BottomNavigation>
  );
}
