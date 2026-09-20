import type {
  SellerOrder,
  SellerPayoutMethod,
  SellerProduct,
  SellerProductSource,
  SellerProductPayload,
  SellerProfile,
  SellerPayoutLimits,
  SellerRevenue,
  SellerTransaction,
  SellerWallet,
  PayoutRequest,
  SellerWalletAdjustment,
} from "@/types/seller";
import type { ProductCoupon, ProductCouponPayload } from "@/types/product";
import type { CursorPageResult, PageResult } from "@/types/admin";
import { PUBLIC_API_BASE_URL } from "./constants";
import { apiRequest, authenticatedFetch, apiErrorFromResponse } from "./api";
import { notifySellerActionCountsChanged } from "@/lib/seller-action-counts";

export type ProductSourceUploadStage = "preparing" | "uploading" | "finalizing";

export type ProductSourceUploadProgress = {
  stage: ProductSourceUploadStage;
  uploadedBytes: number;
  totalBytes: number;
  percent: number;
};

type ProductSourceUploadOptions = {
  signal?: AbortSignal;
  onProgress?: (progress: ProductSourceUploadProgress) => void;
};

type ProductSourceUploadSession = {
  uploadId: string;
  uploadUrl: string;
  expiresAt: string;
  headers: Record<string, string>;
};

async function responseError(response: Response, fallback: string) {
  return apiErrorFromResponse(response, fallback);
}

async function upload(endpoint: string, file: File) {
  const formData = new FormData();
  formData.append("file", file);

  const response = await authenticatedFetch(`${PUBLIC_API_BASE_URL}${endpoint}`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    throw await responseError(response, "Không thể tải tệp lên. Vui lòng thử lại.");
  }

  return response.json();
}

function productFormData(payload: Partial<SellerProductPayload>, assets: { sourceFile?: File | null; imageFiles?: File[] } = {}) {
  const formData = new FormData();
  Object.entries(payload).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    formData.append(key, typeof value === "object" ? JSON.stringify(value) : String(value));
  });
  if (assets.sourceFile) formData.append("sourceFile", assets.sourceFile);
  assets.imageFiles?.forEach((file) => formData.append("demoImages", file));
  return formData;
}

async function submitProductForm<T>(
  endpoint: string,
  method: "POST" | "PATCH",
  payload: Partial<SellerProductPayload> & { sourceUploadId?: string },
  assets: { sourceFile?: File | null; imageFiles?: File[] } = {},
) {
  const response = await authenticatedFetch(`${PUBLIC_API_BASE_URL}${endpoint}`, {
    method,
    body: productFormData(payload, assets),
  });

  if (!response.ok) {
    throw await responseError(response, "Không thể lưu sản phẩm");
  }

  return response.json() as Promise<T>;
}

function reportSourceProgress(options: ProductSourceUploadOptions | undefined, stage: ProductSourceUploadStage, uploadedBytes: number, totalBytes: number) {
  options?.onProgress?.({
    stage,
    uploadedBytes,
    totalBytes,
    percent: totalBytes > 0 ? Math.min(100, Math.round((uploadedBytes / totalBytes) * 100)) : 0,
  });
}

function putFileDirectly(file: File, session: ProductSourceUploadSession, options?: ProductSourceUploadOptions) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    const cleanup = () => options?.signal?.removeEventListener("abort", abort);

    xhr.open("PUT", session.uploadUrl);
    Object.entries(session.headers).forEach(([name, value]) => {
      xhr.setRequestHeader(name, value);
    });
    xhr.upload.onprogress = (event) => {
      reportSourceProgress(options, "uploading", event.loaded, event.lengthComputable ? event.total : file.size);
    };
    xhr.onload = () => {
      cleanup();
      if (xhr.status >= 200 && xhr.status < 300) {
        reportSourceProgress(options, "uploading", file.size, file.size);
        resolve();
        return;
      }
      reject(new Error("R2 từ chối tệp tải lên. Vui lòng thử lại."));
    };
    xhr.onerror = () => {
      cleanup();
      reject(new Error("Không thể tải tệp lên kho lưu trữ. Kiểm tra kết nối hoặc cấu hình CORS rồi thử lại."));
    };
    xhr.onabort = () => {
      cleanup();
      reject(new DOMException("Đã hủy tải tệp.", "AbortError"));
    };

    if (options?.signal?.aborted) {
      xhr.abort();
      return;
    }
    options?.signal?.addEventListener("abort", abort, { once: true });
    reportSourceProgress(options, "uploading", 0, file.size);
    xhr.send(file);
  });
}

async function uploadProductSourceDirect(file: File, productId: string | undefined, options?: ProductSourceUploadOptions) {
  reportSourceProgress(options, "preparing", 0, file.size);
  const endpoint = productId ? `/seller/products/${productId}/source/upload-session` : "/seller/product-source/upload-session";
  const session = await apiRequest<ProductSourceUploadSession>(endpoint, {
    method: "POST",
    body: JSON.stringify({
      fileName: file.name,
      fileSize: file.size,
      mimeType: file.type || "application/octet-stream",
    }),
    signal: options?.signal,
  });
  await putFileDirectly(file, session, options);
  return session.uploadId;
}

export const sellerApi = {
  getProfile() {
    return apiRequest<SellerProfile | null>("/seller/profile");
  },
  actionCounts() {
    return apiRequest<{ disputes: number; productsNeedAttention: number }>("/seller/action-counts");
  },
  upsertProfile(payload: { shopName: string; bio?: string }) {
    return apiRequest<SellerProfile>("/seller/profile", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  async becomeSeller(payload: { shopName: string; bio?: string; avatar?: File | null }) {
    const formData = new FormData();
    formData.append("shopName", payload.shopName);
    if (payload.bio) formData.append("bio", payload.bio);
    if (payload.avatar) formData.append("avatar", payload.avatar);

    const response = await authenticatedFetch(`${PUBLIC_API_BASE_URL}/seller/become`, {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
      throw await responseError(response, "Không thể tạo hồ sơ người bán");
    }

    return response.json() as Promise<{
      profile: SellerProfile;
      message: string;
    }>;
  },
  getProducts() {
    return apiRequest<SellerProduct[]>("/seller/products");
  },
  getProductsPage(params: { page?: number; limit?: number } = {}) {
    return apiRequest<PageResult<SellerProduct>>(`/seller/products/page${qs(params)}`);
  },
  getProduct(id: string) {
    return apiRequest<SellerProduct>(`/seller/products/${id}`);
  },
  getProductSource(id: string) {
    return apiRequest<SellerProductSource | null>(`/seller/products/${id}/source`);
  },
  /** @deprecated Use getProductVersionsPage for bounded history loading. */
  getProductVersions(id: string) {
    return apiRequest<SellerProductSource[]>(`/seller/products/${id}/versions`);
  },
  getProductVersionsPage(
    id: string,
    params: { cursor?: string; limit?: number } = {},
  ) {
    return apiRequest<CursorPageResult<SellerProductSource>>(
      `/seller/products/${id}/versions/page${qs(params)}`,
    );
  },
  async createProduct(
    payload: SellerProductPayload,
    assets: {
      sourceFile?: File | null;
      imageFiles?: File[];
      upload?: ProductSourceUploadOptions;
    } = {},
  ) {
    const sourceUploadId = assets.sourceFile ? await uploadProductSourceDirect(assets.sourceFile, undefined, assets.upload) : undefined;
    if (assets.sourceFile) {
      reportSourceProgress(assets.upload, "finalizing", assets.sourceFile.size, assets.sourceFile.size);
    }
    return submitProductForm<SellerProduct>("/seller/products", "POST", { ...payload, sourceUploadId }, { imageFiles: assets.imageFiles });
  },
  updateProduct(id: string, payload: Partial<SellerProductPayload>, assets?: { sourceFile?: File | null; imageFiles?: File[] }) {
    return submitProductForm<SellerProduct>(`/seller/products/${id}`, "PATCH", payload, assets);
  },
  getCoupons(productId: string) {
    return apiRequest<ProductCoupon[]>(`/seller/products/${productId}/coupons`);
  },
  getCouponsPage(productId: string, params: { page?: number; limit?: number } = {}) {
    return apiRequest<PageResult<ProductCoupon>>(`/seller/products/${productId}/coupons/page${qs(params)}`);
  },
  createCoupon(productId: string, payload: ProductCouponPayload) {
    return apiRequest<ProductCoupon>(`/seller/products/${productId}/coupons`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateCoupon(productId: string, couponId: string, payload: Partial<ProductCouponPayload>) {
    return apiRequest<ProductCoupon>(`/seller/products/${productId}/coupons/${couponId}`, { method: "PATCH", body: JSON.stringify(payload) });
  },
  disableCoupon(productId: string, couponId: string) {
    return apiRequest<ProductCoupon>(`/seller/products/${productId}/coupons/${couponId}`, { method: "DELETE" });
  },
  async submitProduct(id: string) {
    const result = await apiRequest<SellerProduct>(`/seller/products/${id}/submit`, {
      method: "PATCH",
    });
    notifySellerActionCountsChanged();
    return result;
  },
  hideProduct(id: string) {
    return apiRequest<SellerProduct>(`/seller/products/${id}/hide`, {
      method: "PATCH",
    });
  },
  showProduct(id: string) {
    return apiRequest<SellerProduct>(`/seller/products/${id}/show`, {
      method: "PATCH",
    });
  },
  deleteProduct(id: string) {
    return apiRequest<{ message: string }>(`/seller/products/${id}`, {
      method: "DELETE",
    });
  },
  uploadImages(productId: string, files: File[]) {
    const formData = new FormData();
    files.forEach((file) => formData.append("demoImages", file));

    return authenticatedFetch(`${PUBLIC_API_BASE_URL}/seller/products/${productId}/images`, {
      method: "POST",
      body: formData,
    }).then(async (response) => {
      if (!response.ok) {
        throw await responseError(response, "Không thể tải ảnh lên. Vui lòng thử lại.");
      }
      return response.json();
    });
  },
  deleteImage(productId: string, imageId: string) {
    return apiRequest<{ message: string }>(`/seller/products/${productId}/images/${imageId}`, {
      method: "DELETE",
    });
  },
  reorderImages(productId: string, imageIds: string[]) {
    return apiRequest<SellerProduct["images"]>(`/seller/products/${productId}/images/reorder`, {
      method: "PATCH",
      body: JSON.stringify({ imageIds }),
    });
  },
  uploadProfileAvatar(file: File) {
    return upload("/seller/profile/avatar", file) as Promise<SellerProfile>;
  },
  async createProductVersion(productId: string, payload: { version: string; changelog: string; file: File }, options?: ProductSourceUploadOptions) {
    const uploadId = await uploadProductSourceDirect(payload.file, productId, options);
    reportSourceProgress(options, "finalizing", payload.file.size, payload.file.size);
    return apiRequest<SellerProductSource>(`/seller/products/${productId}/versions/finalize`, {
      method: "POST",
      body: JSON.stringify({
        uploadId,
        version: payload.version,
        changelog: payload.changelog,
      }),
      signal: options?.signal,
    });
  },
  async downloadProductSource(productId: string, fileName: string) {
    const response = await authenticatedFetch(`${PUBLIC_API_BASE_URL}/seller/products/${productId}/source/download`);
    if (!response.ok) {
      throw await responseError(response, "Không thể tải tệp nguồn xuống. Vui lòng thử lại.");
    }

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
  async downloadProductVersion(productId: string, versionId: string, fileName: string) {
    const response = await authenticatedFetch(`${PUBLIC_API_BASE_URL}/seller/products/${productId}/versions/${versionId}/download`);
    if (!response.ok) {
      throw await responseError(response, "Không thể tải phiên bản xuống. Vui lòng thử lại.");
    }
    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
  getOrders() {
    return apiRequest<SellerOrder[]>("/seller/orders");
  },
  getOrdersPage(params: { page?: number; limit?: number } = {}) {
    return apiRequest<PageResult<SellerOrder>>(`/seller/orders/page${qs(params)}`);
  },
  getOrder(id: string) {
    return apiRequest<SellerOrder>(`/seller/orders/${id}`);
  },
  getRevenue() {
    return apiRequest<SellerRevenue>("/seller/revenue");
  },
  getReviews() {
    return apiRequest<
      Array<{
        id: string;
        rating: number;
        content?: string | null;
        status: string;
        product: {
          id: string;
          title: string;
          averageRating: number;
          reviewCount: number;
        };
      }>
    >("/seller/reviews");
  },
  getReviewsPage(params: { page?: number; limit?: number } = {}) {
    return apiRequest<
      PageResult<{
        id: string;
        rating: number;
        content?: string | null;
        status: string;
        product: {
          id: string;
          title: string;
          averageRating: number;
          reviewCount: number;
        };
      }>
    >(`/seller/reviews/page${qs(params)}`);
  },
  getWallet() {
    return apiRequest<SellerWallet>("/seller/wallet");
  },
  getWalletTransactions(params: { page?: number; limit?: number; status?: string } = {}) {
    return apiRequest<PageResult<SellerTransaction>>(`/seller/wallet/transactions${qs(params)}`);
  },
  getWalletAdjustments(params: { page?: number; limit?: number } = {}) {
    return apiRequest<PageResult<SellerWalletAdjustment>>(`/seller/wallet/adjustments${qs(params)}`);
  },
  getPayouts(params: { page?: number; limit?: number; status?: string } = {}) {
    return apiRequest<PageResult<PayoutRequest>>(`/seller/payouts${qs(params)}`);
  },
  getPayoutLimits() {
    return apiRequest<SellerPayoutLimits>("/seller/payouts/limits");
  },
  createPayout(payload: { idempotencyKey: string; amount: number; bankName?: string; bankAccountNumber?: string; bankAccountName?: string }) {
    return apiRequest<PayoutRequest>("/seller/payouts", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  getPayoutMethod() {
    return apiRequest<{
      configured: boolean;
      payoutMethod: SellerPayoutMethod | null;
    }>("/seller/payout-method");
  },
  updatePayoutMethod(payload: { bankName: string; bankBin?: string; bankAccountNumber: string; bankAccountName: string }) {
    return apiRequest<SellerPayoutMethod>("/seller/payout-method", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
};

function qs(params: Record<string, string | number | undefined>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") search.set(key, String(value));
  });
  const value = search.toString();
  return value ? `?${value}` : "";
}
