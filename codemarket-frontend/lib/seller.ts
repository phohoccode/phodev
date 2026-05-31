import type {
  SellerOrder,
  SellerProduct,
  SellerProductPayload,
  SellerProfile,
  SellerRevenue,
} from '@/types/seller';
import { API_BASE_URL } from './constants';
import { apiRequest } from './api';
import { getAccessToken } from './auth';

function requireToken() {
  const token = getAccessToken();
  if (!token) throw new Error('Vui long dang nhap bang tai khoan seller.');
  return token;
}

async function upload(endpoint: string, file: File) {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${requireToken()}` },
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
    return apiRequest<SellerProfile | null>('/seller/profile', { token: requireToken() });
  },
  upsertProfile(payload: { shopName: string; bio?: string; avatarUrl?: string }) {
    return apiRequest<SellerProfile>('/seller/profile', {
      method: 'PATCH',
      token: requireToken(),
      body: JSON.stringify(payload),
    });
  },
  getProducts() {
    return apiRequest<SellerProduct[]>('/seller/products', { token: requireToken() });
  },
  getProduct(id: string) {
    return apiRequest<SellerProduct>(`/seller/products/${id}`, { token: requireToken() });
  },
  createProduct(payload: SellerProductPayload) {
    return apiRequest<SellerProduct>('/seller/products', {
      method: 'POST',
      token: requireToken(),
      body: JSON.stringify(payload),
    });
  },
  updateProduct(id: string, payload: Partial<SellerProductPayload>) {
    return apiRequest<SellerProduct>(`/seller/products/${id}`, {
      method: 'PATCH',
      token: requireToken(),
      body: JSON.stringify(payload),
    });
  },
  submitProduct(id: string) {
    return apiRequest<SellerProduct>(`/seller/products/${id}/submit`, {
      method: 'PATCH',
      token: requireToken(),
    });
  },
  hideProduct(id: string) {
    return apiRequest<SellerProduct>(`/seller/products/${id}/hide`, {
      method: 'PATCH',
      token: requireToken(),
    });
  },
  showProduct(id: string) {
    return apiRequest<SellerProduct>(`/seller/products/${id}/show`, {
      method: 'PATCH',
      token: requireToken(),
    });
  },
  deleteProduct(id: string) {
    return apiRequest<{ message: string }>(`/seller/products/${id}`, {
      method: 'DELETE',
      token: requireToken(),
    });
  },
  uploadImage(productId: string, file: File) {
    return upload(`/seller/products/${productId}/images`, file);
  },
  uploadSourceFile(productId: string, file: File) {
    return upload(`/seller/products/${productId}/files`, file);
  },
  getOrders() {
    return apiRequest<SellerOrder[]>('/seller/orders', { token: requireToken() });
  },
  getRevenue() {
    return apiRequest<SellerRevenue>('/seller/revenue', { token: requireToken() });
  },
};
