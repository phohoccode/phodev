import type { Metadata } from "next";
import { FollowedShopsManager } from "@/components/seller/followed-shops-manager";
import { noIndexMetadata } from "@/lib/seo";

export const metadata: Metadata = noIndexMetadata("Gian hàng đang theo dõi");

export default function FollowingPage() {
  return <FollowedShopsManager />;
}
