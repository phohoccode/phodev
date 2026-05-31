import type { Product } from './product';

export type SellerStatus = 'pending' | 'approved' | 'rejected' | 'suspended';
export type ProductStatus = 'draft' | 'pending' | 'approved' | 'rejected' | 'hidden';

export interface SellerProfile {
  id: string;
  userId: string;
  shopName: string;
  slug: string;
  bio?: string | null;
  avatarUrl?: string | null;
  status: SellerStatus;
  createdAt: string;
  updatedAt: string;
}

export interface SellerProduct extends Product {
  status: ProductStatus;
  images: Array<{ id: string; url: string; path: string; isThumbnail: boolean }>;
  files: Array<{
    id: string;
    originalName: string;
    fileName: string;
    fileExt: string;
    size: number;
    isActive: boolean;
  }>;
}

export interface SellerOrder {
  id: string;
  orderNumber: string;
  status: 'pending' | 'paid' | 'cancelled' | 'refunded';
  total: number;
  createdAt: string;
  paidAt?: string | null;
  user?: { id: string; email: string; fullName?: string | null };
  items: Array<{
    id: string;
    productId: string;
    productTitle: string;
    productSlug: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
  }>;
}

export interface SellerRevenue {
  totalRevenue: number;
  totalSales: number;
  orderItemCount: number;
  monthlyRevenue: Array<{ month: string; revenue: number }>;
  topProducts: Array<{
    productId: string;
    title: string;
    slug: string;
    sales: number;
    revenue: number;
  }>;
}

export interface SellerProductPayload {
  categoryId: string;
  title: string;
  shortDescription?: string;
  description: string;
  price: number;
  demoUrl?: string;
  technologies?: string[];
}
