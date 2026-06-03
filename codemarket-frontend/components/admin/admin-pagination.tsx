"use client";

import type { PageResult } from "@/types/admin";
import { Button } from "../ui/button";

interface AdminPaginationProps {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (page: number) => void;
}

export function AdminPagination({
  page,
  totalPages,
  total,
  onPageChange,
}: AdminPaginationProps) {
  if (totalPages <= 1) return null;

  return (
    <div className="mt-4 flex flex-col justify-between gap-3 border-t-2 border-black pt-4 sm:flex-row sm:items-center">
      <p className="text-sm font-black uppercase text-muted">
        Trang {page} / {totalPages} - {total} bản ghi
      </p>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="secondary"
          className="h-10"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Trước
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="h-10"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Tiếp theo
        </Button>
      </div>
    </div>
  );
}

export function pageMeta<T>(result: PageResult<T>) {
  return {
    page: result.page,
    totalPages: result.totalPages,
    total: result.total,
  };
}
