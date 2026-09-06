import { apiClient } from "@/services/api";
import type { ProductQuery, ProductPage, MarketplaceCategory, MarketplaceProduct, MarketplaceSellerProfile, SellerProductQuery, MarketplaceReview, MarketplaceReviewPage } from "./types";

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : {};

const asString = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value : undefined;

const asNumber = (value: unknown, fallback = 0): number => {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const asNullableNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : null;
};

function mapReview(value: unknown): MarketplaceReview | undefined {
  const review = asRecord(value);
  const id = asString(review.id);
  if (!id) return undefined;
  const user = asRecord(review.user);
  return {
    id,
    rating: asNumber(review.rating),
    content: asString(review.content),
    createdAt: asString(review.createdAt),
    user: {
      fullName: asString(user.fullName),
      username: asString(user.username),
      avatarUrl: asString(user.avatarUrl),
    },
  };
}

function mapReviewPage(value: unknown): MarketplaceReviewPage {
  const data = asRecord(value);
  const items = (Array.isArray(data.items) ? data.items : []).reduce<MarketplaceReview[]>(
    (all, item) => {
      const review = mapReview(item);
      if (review) all.push(review);
      return all;
    },
    [],
  );
  const page = Math.max(1, asNumber(data.page, 1));
  const limit = Math.max(1, asNumber(data.limit, 20));
  const total = Math.max(items.length, asNumber(data.total, items.length));
  const totalPages = Math.max(1, asNumber(data.totalPages, Math.ceil(total / limit)));
  return {
    items,
    total,
    page,
    limit,
    totalPages,
    hasNext: data.hasNext === true || page < totalPages,
    hasPrev: data.hasPrev === true || page > 1,
  };
}

function mapCategory(value: unknown): MarketplaceCategory | undefined {
  const item = asRecord(value);
  const id = asString(item.id);
  const name = asString(item.name);
  const slug = asString(item.slug);
  if (!id || !name || !slug) return undefined;
  return { id, name, slug, description: asString(item.description), iconUrl: asString(item.iconUrl) };
}

function mapProduct(value: unknown): MarketplaceProduct | undefined {
  const item = asRecord(value);
  const id = asString(item.id);
  const title = asString(item.title);
  const slug = asString(item.slug);
  if (!id || !title || !slug) return undefined;
  const rawImages = Array.isArray(item.images) ? item.images : [];
  const images = rawImages.reduce<MarketplaceProduct["images"]>((all, raw) => {
    const image = asRecord(raw);
    const imageId = asString(image.id);
    const url = asString(image.url);
    if (imageId && url) all.push({ id: imageId, url, alt: asString(image.alt), sortOrder: asNumber(image.sortOrder) });
    return all;
  }, []);
  const category = mapCategory(item.category);
  const sellerRecord = asRecord(item.seller);
  const sellerId = asString(sellerRecord.id);
  const sellerName = asString(sellerRecord.shopName);
  const sellerSlug = asString(sellerRecord.slug);
  const seller = sellerId && sellerName && sellerSlug
    ? { id: sellerId, shopName: sellerName, slug: sellerSlug, avatarUrl: asString(sellerRecord.avatarUrl), rating: asNumber(sellerRecord.rating), productCount: asNumber(sellerRecord.productCount) }
    : undefined;
  const rawTechnologies = Array.isArray(item.technologies) ? item.technologies : [];
  const technologies = rawTechnologies.filter((technology): technology is string => typeof technology === "string");
  return {
    id,
    title,
    slug,
    shortDescription: asString(item.shortDescription),
    description: asString(item.description),
    price: asNumber(item.price),
    demoUrl: asString(item.demoUrl),
    averageRating: asNumber(item.averageRating),
    reviewCount: asNumber(item.reviewCount),
    salesCount: asNumber(item.salesCount),
    createdAt: asString(item.createdAt),
    category,
    technologies,
    image: asString(item.image) ?? images[0]?.url,
    images,
    seller,
  };
}

function mapPage(value: unknown): ProductPage {
  const data = asRecord(value);
  const items = (Array.isArray(data.items) ? data.items : []).reduce<MarketplaceProduct[]>((all, item) => { const product = mapProduct(item); if (product) all.push(product); return all; }, []);
  const page = Math.max(1, asNumber(data.page, 1));
  const limit = Math.max(1, asNumber(data.limit, 12));
  const total = Math.max(items.length, asNumber(data.total, items.length));
  const totalPages = Math.max(1, asNumber(data.totalPages, Math.ceil(total / limit)));
  return { items, total, page, limit, totalPages, hasNext: data.hasNext === true || page < totalPages, hasPrev: data.hasPrev === true || page > 1 };
}

export async function getProducts(query: ProductQuery = {}, signal?: AbortSignal): Promise<ProductPage> {
  const response = await apiClient.get<unknown>("/products", { query: query as Record<string, string | number | boolean | null | undefined>, signal });
  return mapPage(response);
}

export async function getSellerProducts(
  slug: string,
  query: SellerProductQuery = {},
  signal?: AbortSignal,
): Promise<ProductPage> {
  const response = await apiClient.get<unknown>(
    `/sellers/${encodeURIComponent(slug)}/products`,
    {
      query: query as Record<string, string | number | boolean | null | undefined>,
      signal,
    },
  );
  return mapPage(response);
}

export async function getCategories(signal?: AbortSignal): Promise<MarketplaceCategory[]> {
  const response = await apiClient.get<unknown>("/products/categories", { signal });
  const values = Array.isArray(response) ? response : asRecord(response).items;
  return (Array.isArray(values) ? values : []).reduce<MarketplaceCategory[]>((all, item) => { const category = mapCategory(item); if (category) all.push(category); return all; }, []);
}

export async function getProduct(slug: string, signal?: AbortSignal): Promise<MarketplaceProduct> {
  const response = await apiClient.get<unknown>(`/products/${encodeURIComponent(slug)}`, { signal });
  const product = mapProduct(response);
  if (!product) throw new Error("Dữ liệu sản phẩm không hợp lệ.");
  const rawReviews = asRecord(response).reviews;
  product.reviews = (Array.isArray(rawReviews) ? rawReviews : []).reduce<NonNullable<MarketplaceProduct["reviews"]>>((all, raw) => {
    const review = mapReview(raw);
    if (review) all.push(review);
    return all;
  }, []);
  return product;
}

export async function getProductReviews(
  productId: string,
  page = 1,
  limit = 20,
  signal?: AbortSignal,
): Promise<MarketplaceReviewPage> {
  const response = await apiClient.get<unknown>(
    `/products/${encodeURIComponent(productId)}/reviews/page`,
    { query: { page, limit }, signal },
  );
  return mapReviewPage(response);
}

export async function getSeller(slug: string, signal?: AbortSignal): Promise<MarketplaceSellerProfile> {
  const response = await apiClient.get<unknown>(`/sellers/${encodeURIComponent(slug)}`, { signal });
  const item = asRecord(response);
  const id = asString(item.id); const shopName = asString(item.shopName); const valueSlug = asString(item.slug);
  if (!id || !shopName || !valueSlug) throw new Error("Dữ liệu gian hàng không hợp lệ.");
  return { id, shopName, slug: valueSlug, avatarUrl: asString(item.avatarUrl), bio: asString(item.bio), totalProducts: asNumber(item.totalProducts), averageRating: asNullableNumber(item.averageRating), reviewCount: asNumber(item.reviewCount), totalSales: asNumber(item.totalSales), joinedAt: asString(item.joinedAt) };
}
