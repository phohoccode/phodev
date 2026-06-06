"use client";

import { useEffect, useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import type { UserRole } from "@/types/user";

interface AuthGateProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
  requireSellerProfile?: boolean;
}

export function AuthGate({
  children,
  allowedRoles,
  requireSellerProfile = false,
}: AuthGateProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading } = useAuth();
  const allowed = useMemo(
    () => allowedRoles ?? ["user", "seller", "admin"],
    [allowedRoles],
  );

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    if (!allowed.includes(user.role.name)) {
      router.replace(user.role.name === "seller" ? "/seller" : "/dashboard");
      return;
    }
    if (requireSellerProfile && !user.hasSellerProfile) {
      router.replace("/become-seller");
    }
  }, [allowed, loading, pathname, requireSellerProfile, router, user]);

  if (
    loading ||
    !user ||
    !allowed.includes(user.role.name) ||
    (requireSellerProfile && !user.hasSellerProfile)
  ) {
    return (
      <div className="mx-auto max-w-[90rem] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
        <div className="neo-card bg-white p-6 font-black uppercase">
          Đang kiểm tra quyền truy cập...
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
