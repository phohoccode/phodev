import type { Cart, DownloadFile, Order, Payment, PurchasedProduct } from '@/types/order';
import { API_BASE_URL } from './constants';
import { apiRequest } from './api';
import { getAccessToken } from './auth';

function requireToken() {
  const token = getAccessToken();

  if (!token) {
    throw new Error('Vui long dang nhap de tiep tuc.');
  }

  return token;
}

export const cartApi = {
  getCart() {
    return apiRequest<Cart>('/cart', { token: requireToken() });
  },
  addItem(productId: string, quantity = 1) {
    return apiRequest<Cart>('/cart/items', {
      method: 'POST',
      token: requireToken(),
      body: JSON.stringify({ productId, quantity }),
    });
  },
  updateItem(itemId: string, quantity: number) {
    return apiRequest<Cart>(`/cart/items/${itemId}`, {
      method: 'PATCH',
      token: requireToken(),
      body: JSON.stringify({ quantity }),
    });
  },
  removeItem(itemId: string) {
    return apiRequest<Cart>(`/cart/items/${itemId}`, {
      method: 'DELETE',
      token: requireToken(),
    });
  },
  clear() {
    return apiRequest<Cart>('/cart', {
      method: 'DELETE',
      token: requireToken(),
    });
  },
};

export const orderApi = {
  createFromCart() {
    return apiRequest<Order>('/orders', {
      method: 'POST',
      token: requireToken(),
      body: JSON.stringify({}),
    });
  },
  getMine() {
    return apiRequest<Order[]>('/orders', { token: requireToken() });
  },
  getOne(orderId: string) {
    return apiRequest<Order>(`/orders/${orderId}`, { token: requireToken() });
  },
};

export const paymentApi = {
  payMock(orderId: string, shouldSucceed = true) {
    return apiRequest<Payment>('/payments/mock', {
      method: 'POST',
      token: requireToken(),
      body: JSON.stringify({ orderId, shouldSucceed }),
    });
  },
};

export const downloadApi = {
  getPurchasedProducts() {
    return apiRequest<PurchasedProduct[]>('/downloads', { token: requireToken() });
  },
  getProductFiles(productId: string) {
    return apiRequest<DownloadFile[]>(`/downloads/products/${productId}`, {
      token: requireToken(),
    });
  },
  async downloadFile(fileId: string, fileName: string) {
    const token = requireToken();
    const response = await fetch(`${API_BASE_URL}/downloads/files/${fileId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) {
      const data = await response.json().catch(() => null);
      throw new Error(data?.message ?? 'Download failed');
    }

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};
