import { BottomNavigation, Icon } from "zmp-ui";
import { useLocation } from "zmp-ui";
import { ROUTES } from "@/constants/routes";

const tabs = [
  { key: ROUTES.home, label: "Trang chủ", icon: "zi-home" },
  { key: ROUTES.products, label: "Sản phẩm", icon: "zi-search" },
  { key: ROUTES.cart, label: "Giỏ hàng", icon: "zi-more-grid" },
  { key: ROUTES.orders, label: "Đơn mua", icon: "zi-list-1" },
  { key: ROUTES.profile, label: "Tài khoản", icon: "zi-user" },
] as const;

function activeTab(pathname: string): string {
  if (pathname.startsWith("/products")) return ROUTES.products;
  if (pathname.startsWith("/cart")) return ROUTES.cart;
  if (pathname.startsWith("/orders")) return ROUTES.orders;
  if (pathname.startsWith("/profile")) return ROUTES.profile;
  return ROUTES.home;
}

export function BottomNav() {
  const { pathname } = useLocation();
  return (
    <BottomNavigation activeKey={activeTab(pathname)} fixed zIndex={20} className="mini-app-bottom-nav">
      {tabs.map((tab) => (
        <BottomNavigation.Item key={tab.key} itemKey={tab.key} label={tab.label} linkTo={tab.key} icon={<Icon icon={tab.icon} />} />
      ))}
    </BottomNavigation>
  );
}
