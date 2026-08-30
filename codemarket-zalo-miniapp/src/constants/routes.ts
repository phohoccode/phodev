export const ROUTES = {
  home: "/",
  products: "/products",
  productDetailPattern: "/products/:id",
  productDetail: (id: string): string => `/products/${encodeURIComponent(id)}`,
  cart: "/cart",
  orders: "/orders",
  profile: "/profile",
} as const;
