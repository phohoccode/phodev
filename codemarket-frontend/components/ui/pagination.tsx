"use client";

import type { PageResult } from "@/types/admin";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "./button";

export interface PaginationProps {
  page: number;
  totalPages: number;
  total?: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}

/** Presentational numbered/page navigation shared by all web surfaces. */
export function Pagination({
  page,
  totalPages,
  total,
  onPageChange,
  disabled = false,
}: PaginationProps) {
  if (totalPages <= 1) return null;

  return (
    <nav
      aria-label="Phân trang"
      className="mt-4 flex flex-col justify-between gap-3 border-t-2 border-black pt-4 sm:flex-row sm:items-center"
    >
      <p className="text-sm font-black uppercase text-muted">
        Trang {page} / {totalPages}
        {typeof total === "number" ? ` - ${total} bản ghi` : ""}
      </p>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="secondary"
          className="h-10"
          disabled={disabled || page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          aria-label="Trang trước"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" />
          Trước
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="h-10"
          disabled={disabled || page >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          aria-label="Trang sau"
        >
          Tiếp theo
          <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
        </Button>
      </div>
    </nav>
  );
}

export function pageMeta<T>(result: PageResult<T>) {
  return {
    page: result.page,
    totalPages: result.totalPages,
    total: result.total,
  };
}
