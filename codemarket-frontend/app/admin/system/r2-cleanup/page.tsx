import { Suspense } from "react";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { R2CleanupOperations } from "@/components/admin/r2-cleanup-operations";

export default function AdminR2CleanupPage() {
  return (
    <Suspense fallback={<AdminLoadingState label="Đang tải mục xử lý tệp..." />}>
      <R2CleanupOperations />
    </Suspense>
  );
}
