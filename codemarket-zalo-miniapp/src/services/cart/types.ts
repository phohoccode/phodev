export interface CartProduct {
  id: string;
  title: string;
  slug: string;
  price: number;
  status?: string;
  deletedAt?: string | null;
  thumbnailUrl?: string | null;
  seller?: { id: string; shopName: string; slug: string };
}

export interface CartItem {
  id: string;
  productId: string;
  price: number;
  originalPrice: number;
  discountAmount: number;
  lineTotal: number;
  couponError?: string | null;
  product: CartProduct;
}

export interface Cart {
  id: string;
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  discountTotal: number;
  total: number;
  updatedAt?: string;
}
