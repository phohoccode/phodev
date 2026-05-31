import type {
  SellerOrder,
  SellerProduct,
  SellerProductPayload,
  SellerProfile,
  SellerRevenue,
} from '@/types/seller';
import { API_BASE_URL } from './constants';
import { apiRequest } from './api';

async function upload(endpoint: string, file: File) {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: 'POST',
    credentials: 'include',
    body: formData,
  });

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.message ?? 'Upload failed');
  }

  return response.json();
}

export const sellerApi = {
  getProfile() {
    return apiRequest<SellerProfile | null>('/seller/profile');
  },
  upsertProfile(payload: { shopName: string; bio?: string; avatarUrl?: string }) {
    return apiRequest<SellerProfile>('/seller/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  becomeSeller(payload: { shopName: string; bio?: string; avatarUrl?: string }) {
    return apiRequest<{ profile: SellerProfile; message: string }>('/seller/become', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getProducts() {
    return apiRequest<SellerProduct[]>('/seller/products');
  },
  getProduct(id: string) {
    return apiRequest<SellerProduct>(`/seller/products/${id}`);
  },
  createProduct(payload: SellerProductPayload) {
    return apiRequest<SellerProduct>('/seller/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateProduct(id: string, payload: Partial<SellerProductPayload>) {
    return apiRequest<SellerProduct>(`/seller/products/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  submitProduct(id: string) {
    return apiRequest<SellerProduct>(`/seller/products/${id}/submit`, {
      method: 'PATCH',
    });
  },
  hideProduct(id: string) {
    return apiRequest<SellerProduct>(`/seller/products/${id}/hide`, {
      method: 'PATCH',
    });
  },
  showProduct(id: string) {
    return apiRequest<SellerProduct>(`/seller/products/${id}/show`, {
      method: 'PATCH',
    });
  },
  deleteProduct(id: string) {
    return apiRequest<{ message: string }>(`/seller/products/${id}`, {
      method: 'DELETE',
    });
  },
  uploadImage(productId: string, file: File) {
    return upload(`/seller/products/${productId}/images`, file);
  },
  uploadSourceFile(productId: string, file: File) {
    return upload(`/seller/products/${productId}/files`, file);
  },
  getOrders() {
    return apiRequest<SellerOrder[]>('/seller/orders');
  },
  getOrder(id: string) {
    return apiRequest<SellerOrder>(`/seller/orders/${id}`);
  },
  getRevenue() {
    return apiRequest<SellerRevenue>('/seller/revenue');
  },
  getReviews() {
    return apiRequest<Array<{ id: string; rating: number; content?: string | null; status: string; product: { id: string; title: string; averageRating: number; reviewCount: number } }>>('/seller/reviews');
  },
};
