import type { Metadata } from "next";
import {
  HomePageClient,
  type HomePageInitialData,
} from "@/components/home/home-page-client";
import { defaultProductFilters } from "@/lib/product-filters";
import { buildMetadata } from "@/lib/seo";
import {
  getPublicCategories,
  getPublicProducts,
  getPublicSellerRanking,
  PublicMarketplaceApiError,
} from "@/lib/server/public-marketplace";
import { fallbackUnlessMaintenance } from "@/lib/server/maintenance";
import type { SellerRankingItem } from "@/types/seller-ranking";

export const metadata: Metadata = buildMetadata({
  title: "Marketplace mã nguồn và template",
  description:
    "Khám phá mã nguồn, template, plugin và sản phẩm số đã được chọn lọc cho lập trình viên.",
  path: "/",
  keywords: ["mã nguồn", "template", "plugin", "marketplace"],
});

export const dynamic = "force-dynamic";

async function getHomePageData(): Promise<HomePageInitialData> {
  try {
    const [categories, latest, bestSellers, topRated, topSellers] = await Promise.all([
      getPublicCategories(),
      getPublicProducts({ ...defaultProductFilters, sort: "latest" }, 1, 3),
      getPublicProducts(
        { ...defaultProductFilters, sort: "best_selling" },
        1,
        3,
      ),
      getPublicProducts(
        { ...defaultProductFilters, sort: "highest_rating" },
        1,
        3,
      ),
      fallbackUnlessMaintenance(getPublicSellerRanking("month", 5), null),
    ]);

    return {
      categories,
      latest: latest.items,
      bestSellers: bestSellers.items,
      topRated: topRated.items,
      total: latest.total,
      topSellers: topSellers?.items ?? [],
      error: "",
    };
  } catch (error) {
    if (!(error instanceof PublicMarketplaceApiError)) throw error;
    return {
      categories: [],
      latest: [],
      bestSellers: [],
      topRated: [],
      total: 0,
      topSellers: [],
      error: "Không thể tải chợ sản phẩm lúc này. Vui lòng thử lại.",
    };
  }
}

export default async function HomePage() {
  return <HomePageClient data={await getHomePageData()} />;
}
