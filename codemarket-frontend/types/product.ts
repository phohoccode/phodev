export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
}

export interface SellerSummary {
  id: string;
  shopName: string;
  slug: string;
  avatarUrl?: string;
  rating: number;
  productCount: number;
}

export interface Product {
  id: string;
  title: string;
  slug: string;
  shortDescription: string;
  description: string;
  price: number;
  category: Category;
  technologies: string[];
  demoUrl?: string;
  previewTone: "blue" | "green" | "amber" | "rose" | "slate" | "violet";
  seller: SellerSummary;
  averageRating: number;
  reviewCount: number;
  salesCount: number;
  createdAt: string;
  image?: string;
  images?: ProductImage[];
  reviews?: ProductReview[];
  coupons?: ProductCoupon[];
  couponsTotal?: number;
  currentVersion?: {
    version: string | null;
    changelog?: string | null;
    publishedAt?: string | null;
  } | null;
}

export type CouponType = "fixed" | "percent";
export type CouponStatus =
  "ACTIVE" | "PAUSED" | "SCHEDULED" | "EXPIRED" | "SOLD_OUT";

export interface ProductCoupon {
  id: string;
  productId: string;
  code: string;
  type: CouponType;
  value: number;
  minOrderAmount: number | null;
  maxDiscount: number | null;
  usageLimit: number;
  perUserLimit: number;
  reservedCount: number;
  usedCount: number;
  remainingUses: number;
  startsAt?: string | null;
  endsAt?: string | null;
  isActive: boolean;
  isPublic: boolean;
  status: CouponStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ProductCouponPayload {
  code: string;
  type: CouponType;
  value: number;
  minOrderAmount?: number | null;
  maxDiscount?: number | null;
  usageLimit: number;
  perUserLimit: number;
  startsAt?: string | null;
  endsAt?: string | null;
  isActive?: boolean;
  isPublic?: boolean;
}

export interface ProductImage {
  id: string;
  url: string;
  key?: string;
  alt?: string | null;
  sortOrder: number;
}

export interface ProductReview {
  id: string;
  rating: number;
  content?: string | null;
  status: "visible" | "hidden";
  createdAt: string;
  user: {
    id: string;
    fullName?: string | null;
    username?: string | null;
    avatarUrl?: string | null;
  };
}

export interface PaginatedProducts {
  items: Product[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

/** Minimal public product shape used by the quick-search modal. */
export interface ProductSearchResult {
  id: string;
  title: string;
  slug: string;
  shortDescription?: string | null;
  price: number;
  image?: string | null;
  category?: Pick<Category, "id" | "name" | "slug"> | null;
  seller?: Pick<SellerSummary, "id" | "shopName" | "slug"> | null;
}

export interface PaginatedProductSearchResults {
  items: ProductSearchResult[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface SellerPublicProfile {
  id: string;
  shopName: string;
  displayName: string;
  slug: string;
  bio?: string | null;
  avatarUrl?: string | null;
  totalProducts: number;
  averageRating: number | null;
  reviewCount: number;
  totalSales: number;
  followerCount: number;
  joinedAt: string;
}

export interface SellerFollowState {
  following: boolean;
  emailEnabled: boolean;
  followerCount: number;
}

export interface ProductFilters {
  keyword: string;
  category: string;
  technology: string;
  minPrice: string;
  maxPrice: string;
  rating: string;
  sort:
    | "latest"
    | "price_asc"
    | "price_desc"
    | "best_selling"
    | "highest_rating"
    | "most_reviewed";
}
