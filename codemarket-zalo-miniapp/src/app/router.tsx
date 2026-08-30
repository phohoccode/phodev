import { AnimationRoutes, Route } from "zmp-ui";
import HomePage from "@/pages/home";
import ProductsPage from "@/pages/products";
import ProductDetailPage from "@/pages/products/detail";
import SellerDetailPage from "@/pages/sellers/detail";
import CartPage from "@/pages/cart";
import OrdersPage from "@/pages/orders";
import ProfilePage from "@/pages/profile";
import NotFoundPage from "@/pages/not-found";
import { ROUTES } from "@/constants/routes";

export function AppRouter() {
  return (
    <AnimationRoutes>
      <Route path={ROUTES.home} element={<HomePage />} />
      <Route path={ROUTES.products} element={<ProductsPage />} />
      <Route path={ROUTES.productDetailPattern} element={<ProductDetailPage />} />
      <Route path={ROUTES.sellerDetailPattern} element={<SellerDetailPage />} />
      <Route path={ROUTES.cart} element={<CartPage />} />
      <Route path={ROUTES.orders} element={<OrdersPage />} />
      <Route path={ROUTES.profile} element={<ProfilePage />} />
      <Route path="*" element={<NotFoundPage />} />
    </AnimationRoutes>
  );
}
