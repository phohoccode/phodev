import { SearchX } from "lucide-react";
import { VI } from "@/lib/i18n/vi";

interface EmptyStateProps {
  title?: string;
  description?: string;
}

export function EmptyState({
  title = VI.EMPTY_STATES.NO_PRODUCTS,
  description = "Thử đổi từ khóa, danh mục, công nghệ hoặc khoảng giá.",
}: EmptyStateProps) {
  return (
    <div className="neo-panel grid min-h-72 place-items-center p-8 text-center">
      <div>
        <div className="mx-auto grid h-14 w-14 place-items-center border-2 border-black bg-paper shadow-brutal">
          <SearchX className="h-8 w-8 text-black" />
        </div>
        <h3 className="mt-5 text-2xl font-black uppercase text-black">
          {title}
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm font-semibold leading-6 text-muted">
          {description}
        </p>
      </div>
    </div>
  );
}
