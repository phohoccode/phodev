import type { Category, Product } from './product';
import type { Order } from './order';
import type { UserRole } from './user';

export interface PageResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface AdminUser {
  id: string;
  email: string;
  username?: string | null;
  fullName?: string | null;
  status: 'active' | 'blocked';
  createdAt: string;
  role: { id: string; name: UserRole };
  sellerProfile?: { id: string; shopName: string; status: string } | null;
}

export interface AdminProduct extends Product {
  status: 'draft' | 'pending' | 'approved' | 'rejected' | 'hidden';
  rejectReason?: string | null;
}

export interface AdminReview {
  id: string;
  rating: number;
  content?: string | null;
  status: 'visible' | 'hidden';
  createdAt: string;
  user: { id: string; email: string; fullName?: string | null };
  product: { id: string; title: string; slug: string };
}

export interface AdminReport {
  users: number;
  sellers: number;
  products: number;
  orders: number;
  totalRevenue: number;
  topProducts: Array<{ id: string; title: string; slug: string; salesCount: number }>;
  monthlyRevenue: Array<{ month: string; revenue: number }>;
}

export interface AuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: unknown;
  createdAt: string;
  actor?: { id: string; email: string; fullName?: string | null } | null;
}

export type AdminCategory = Category & {
  parentId?: string | null;
  isActive: boolean;
  createdAt: string;
};

export type AdminOrder = Order & {
  user?: { id: string; email: string; fullName?: string | null };
};
