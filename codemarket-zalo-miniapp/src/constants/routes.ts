export const ROUTES = {
  home: "/",
  products: "/products",
  productDetailPattern: "/products/:id",
  productDetail: (id: string): string => `/products/${encodeURIComponent(id)}`,
  sellerDetailPattern: "/sellers/:slug",
  sellerDetail: (slug: string): string => `/sellers/${encodeURIComponent(slug)}`,
  cart: "/cart",
  checkout: "/checkout",
  orders: "/orders",
  orderDetailPattern: "/orders/:id",
  orderDetail: (id: string): string => `/orders/${encodeURIComponent(id)}`,
  profile: "/profile",
} as const;
