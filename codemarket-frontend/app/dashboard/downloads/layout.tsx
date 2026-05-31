import type { Metadata } from "next";
import { VI } from "@/lib/i18n/vi";

export const metadata: Metadata = {
  title: VI.DASHBOARD.DOWNLOADS,
};

export default function DownloadsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
