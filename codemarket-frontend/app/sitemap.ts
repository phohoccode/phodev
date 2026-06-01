import type { MetadataRoute } from "next";
import { defaultProductFilters, productsApi } from "@/lib/products";
import { absoluteUrl } from "@/lib/seo";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const staticRoutes: MetadataRoute.Sitemap = [
    "",
    "/products",
    "/terms",
    "/privacy",
    "/refund-policy",
    "/seller-policy",
  ].map((path) => ({
    url: absoluteUrl(path || "/"),
    lastModified: now,
    changeFrequency: path === "" ? "daily" : "weekly",
    priority: path === "" ? 1 : 0.8,
  }));

  try {
    const [products, categories] = await Promise.all([
      productsApi.list(defaultProductFilters, 1, 100),
      productsApi.categories(),
    ]);

    return [
      ...staticRoutes,
      ...categories.map((category) => ({
        url: absoluteUrl(`/categories/${category.slug}`),
        lastModified: now,
        changeFrequency: "weekly" as const,
        priority: 0.7,
      })),
      ...products.items.map((product) => ({
        url: absoluteUrl(`/products/${product.slug}`),
        lastModified: product.createdAt ? new Date(product.createdAt) : now,
        changeFrequency: "weekly" as const,
        priority: 0.9,
      })),
    ];
  } catch {
    return staticRoutes;
  }
}
