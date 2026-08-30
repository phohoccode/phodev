export const ROUTES = {
  home: "/",
  products: "/products",
  productDetailPattern: "/products/:id",
  productDetail: (id: string): string => `/products/${encodeURIComponent(id)}`,
  sellerDetailPattern: "/sellers/:slug",
  sellerDetail: (slug: string): string => `/sellers/${encodeURIComponent(slug)}`,
  cart: "/cart",
  orders: "/orders",
  profile: "/profile",
} as const;
