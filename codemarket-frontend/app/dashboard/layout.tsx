import type { Metadata } from "next";
import { AuthGate } from '@/components/auth/auth-gate';
import { noIndexMetadata } from "@/lib/seo";

export const metadata: Metadata = noIndexMetadata("Tài khoản");

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <AuthGate>{children}</AuthGate>;
}
