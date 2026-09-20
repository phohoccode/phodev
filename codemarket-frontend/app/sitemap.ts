import type { MetadataRoute } from "next";
import { defaultProductFilters } from "@/lib/product-filters";
import { absoluteUrl } from "@/lib/seo";
import {
  getPublicCategories,
  getPublicProducts,
} from "@/lib/server/public-marketplace";
import type { Product } from "@/types/product";

const SITEMAP_PAGE_SIZE = 50;
const MAX_SITEMAP_API_PAGES = 200;
const MAX_SITEMAP_URLS = 50_000;

export const dynamic = "force-dynamic";

const staticRouteDefinitions = [
  { path: "/", changeFrequency: "daily", priority: 1 },
  { path: "/products", changeFrequency: "daily", priority: 0.9 },
  { path: "/top-sellers", changeFrequency: "daily", priority: 0.8 },
  { path: "/become-seller", changeFrequency: "monthly", priority: 0.7 },
  { path: "/terms", changeFrequency: "monthly", priority: 0.5 },
  { path: "/privacy", changeFrequency: "monthly", priority: 0.5 },
  { path: "/refund-policy", changeFrequency: "monthly", priority: 0.5 },
  { path: "/seller-policy", changeFrequency: "monthly", priority: 0.5 },
] as const;

const staticRoutes: MetadataRoute.Sitemap = staticRouteDefinitions.map(
  ({ path, ...metadata }) => ({
    url: absoluteUrl(path),
    ...metadata,
  }),
);

function validSlug(value: string | null | undefined): value is string {
  return Boolean(value?.trim() && !value.includes("/") && !value.includes("?"));
}

async function getAllPublicProducts() {
  const firstPage = await getPublicProducts(
    defaultProductFilters,
    1,
    SITEMAP_PAGE_SIZE,
  );

  if (firstPage.totalPages > MAX_SITEMAP_API_PAGES) {
    throw new Error(
      "Product sitemap requires more than 200 API pages; add a dedicated sitemap feed before generating it.",
    );
  }

  const products = [...firstPage.items];
  for (let page = 2; page <= firstPage.totalPages; page += 1) {
    const result = await getPublicProducts(
      defaultProductFilters,
      page,
      SITEMAP_PAGE_SIZE,
    );
    products.push(...result.items);
  }

  return products;
}

function deduplicate(entries: MetadataRoute.Sitemap) {
  const uniqueEntries = Array.from(
    entries
      .reduce((urls, entry) => {
        urls.set(entry.url, entry);
        return urls;
      }, new Map<string, MetadataRoute.Sitemap[number]>())
      .values(),
  );

  if (uniqueEntries.length > MAX_SITEMAP_URLS) {
    throw new Error(
      "Sitemap exceeds 50,000 URLs and must be split with generateSitemaps().",
    );
  }

  return uniqueEntries;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (process.env.NEXT_PHASE === "phase-production-build") {
    return staticRoutes;
  }

  const [products, categories] = await Promise.all([
    getAllPublicProducts(),
    getPublicCategories(),
  ]);
  const sellers = new Map<string, Product["seller"]>();

  for (const product of products) {
    if (validSlug(product.seller.slug)) {
      sellers.set(product.seller.slug, product.seller);
    }
  }

  return deduplicate([
    ...staticRoutes,
    ...categories
      .filter((category) => validSlug(category.slug))
      .map((category) => ({
        url: absoluteUrl(`/categories/${category.slug}`),
        changeFrequency: "weekly" as const,
        priority: 0.7,
      })),
    ...products
      .filter((product) => validSlug(product.slug))
      .map((product) => ({
        url: absoluteUrl(`/products/${product.slug}`),
        changeFrequency: "weekly" as const,
        priority: 0.9,
      })),
    ...Array.from(sellers.values()).map((seller) => ({
      url: absoluteUrl(`/sellers/${seller.slug}`),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ]);
}
