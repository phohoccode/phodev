import type { Metadata } from "next";
import { HomePageClient } from '@/components/home/home-page-client';
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Marketplace mã nguồn và template",
  description:
    "Khám phá source code, template, plugin và sản phẩm số đã được chọn lọc cho lập trình viên.",
  path: "/",
  keywords: ["mã nguồn", "template", "plugin", "marketplace"],
});

export default function HomePage() {
  return <HomePageClient />;
}
