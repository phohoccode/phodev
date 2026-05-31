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
  previewTone: 'blue' | 'green' | 'amber' | 'rose' | 'slate' | 'violet';
  seller: SellerSummary;
  averageRating: number;
  reviewCount: number;
  salesCount: number;
  createdAt: string;
}

export interface ProductFilters {
  keyword: string;
  category: string;
  technology: string;
  minPrice: string;
  maxPrice: string;
  sort: 'latest' | 'price_asc' | 'price_desc' | 'best_selling' | 'highest_rating';
}
