import type { Metadata } from "next";
import { AdminLayoutShell } from "@/components/admin/admin-layout-shell";
import { AuthGate } from "@/components/auth/auth-gate";
import { noIndexMetadata } from "@/lib/seo";

export const metadata: Metadata = noIndexMetadata("Quản trị");

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGate allowedRoles={["admin"]}>
      <AdminLayoutShell>{children}</AdminLayoutShell>
    </AuthGate>
  );
}
