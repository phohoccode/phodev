export interface MarketplaceCategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  iconUrl?: string;
}

export interface MarketplaceSeller {
  id: string;
  shopName: string;
  slug: string;
  avatarUrl?: string;
  rating?: number;
  productCount?: number;
}

export interface MarketplaceImage {
  id: string;
  url: string;
  alt?: string;
  sortOrder?: number;
}

export interface MarketplaceReview {
  id: string;
  rating: number;
  content?: string;
  createdAt?: string;
  user?: { fullName?: string; username?: string; avatarUrl?: string };
}

export interface MarketplaceReviewPage {
  items: MarketplaceReview[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface MarketplaceProduct {
  id: string;
  title: string;
  slug: string;
  shortDescription?: string;
  description?: string;
  price: number;
  demoUrl?: string;
  averageRating: number;
  reviewCount: number;
  salesCount: number;
  createdAt?: string;
  category?: MarketplaceCategory;
  technologies: string[];
  image?: string;
  images: MarketplaceImage[];
  seller?: MarketplaceSeller;
  reviews?: MarketplaceReview[];
}

export interface ProductPage {
  items: MarketplaceProduct[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface MarketplaceSellerProfile extends MarketplaceSeller {
  bio?: string;
  totalProducts: number;
  averageRating: number | null;
  reviewCount: number;
  totalSales: number;
  joinedAt?: string;
}

export type ProductSort =
  | "latest"
  | "price_asc"
  | "price_desc"
  | "best_selling"
  | "highest_rating"
  | "most_reviewed";

export interface ProductQuery {
  q?: string;
  category?: string;
  technology?: string;
  minPrice?: number;
  maxPrice?: number;
  rating?: number;
  sort?: ProductSort;
  page?: number;
  limit?: number;
}

export interface SellerProductQuery {
  search?: string;
  sortBy?: ProductSort;
  sortOrder?: "asc" | "desc";
  page?: number;
  limit?: number;
}
