import type { Metadata } from "next";
import { AuthGate } from "@/components/auth/auth-gate";
import { noIndexMetadata } from "@/lib/seo";

export const metadata: Metadata = noIndexMetadata("Thanh toán");

export default function CheckoutLayout({ children }: { children: React.ReactNode }) {
  return <AuthGate>{children}</AuthGate>;
}
