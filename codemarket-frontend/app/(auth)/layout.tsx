import type { Metadata } from "next";
import { noIndexMetadata } from "@/lib/seo";

export const metadata: Metadata = noIndexMetadata("Xác thực tài khoản");

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return children;
}
