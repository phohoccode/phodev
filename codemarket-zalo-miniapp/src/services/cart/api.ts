import { apiClient } from "@/services/api";
import type { Cart } from "./types";

export const cartApi = {
  getCart(signal?: AbortSignal): Promise<Cart> {
    return apiClient.get<Cart>("/cart", { signal });
  },
  addItem(productId: string): Promise<Cart> {
    return apiClient.post<Cart>("/cart/items", { productId });
  },
  removeItem(itemId: string): Promise<Cart> {
    return apiClient.delete<Cart>(`/cart/items/${encodeURIComponent(itemId)}`);
  },
  clear(): Promise<Cart> {
    return apiClient.delete<Cart>("/cart");
  },
};
