import type { Metadata } from "next";
import { AuthGate } from "@/components/auth/auth-gate";
import { SellerLayoutShell } from "@/components/seller/seller-layout-shell";
import { noIndexMetadata } from "@/lib/seo";

export const metadata: Metadata = noIndexMetadata("Trung tâm người bán");

export default function SellerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGate requireSellerProfile>
      <SellerLayoutShell>{children}</SellerLayoutShell>
    </AuthGate>
  );
}
