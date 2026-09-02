import { useLocation, useNavigate } from "zmp-ui";
import { Header } from "zmp-ui";
import { ROUTES } from "@/constants/routes";
import { env } from "@/config/env";

const titles: Record<string, string> = {
  [ROUTES.home]: "Khám phá",
  [ROUTES.products]: "Sản phẩm",
  [ROUTES.cart]: "Giỏ hàng",
  [ROUTES.profile]: "Tài khoản",
  [ROUTES.checkout]: "Thanh toán",
  [ROUTES.orders]: "Đơn mua",
  [ROUTES.refunds]: "Hoàn tiền",
  [ROUTES.disputes]: "Tranh chấp",
};

export function MobileHeader() {
  const location = useLocation();
  const navigate = useNavigate();
  const isHome = location.pathname === ROUTES.home;
  const title =
    titles[location.pathname] ??
    (location.pathname.startsWith("/products/")
      ? "Chi tiết sản phẩm"
      : location.pathname.startsWith("/orders/")
        ? "Chi tiết đơn hàng"
        : location.pathname.startsWith("/refunds/")
          ? "Chi tiết hoàn tiền"
          : location.pathname.startsWith("/disputes/")
            ? "Chi tiết tranh chấp"
            : location.pathname.startsWith("/sellers/")
              ? "Gian hàng"
              : env.appName);

  return (
    <Header
      title={title}
      showBackIcon={!isHome}
      onBackClick={() => navigate(-1)}
      className="mini-app-header"
    />
  );
}
