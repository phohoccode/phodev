import { AlertTriangle } from "lucide-react";
import { VI } from "@/lib/i18n/vi";

interface ErrorStateProps {
  message?: string;
}

export function ErrorState({
  message = "Không thể tải nội dung. Vui lòng thử lại.",
}: ErrorStateProps) {
  return (
    <div className="border-2 border-black bg-punch p-4 text-black shadow-brutal">
      <div className="flex items-center gap-2 text-sm font-black uppercase">
        <AlertTriangle aria-hidden="true" className="h-5 w-5" />
        {VI.MESSAGES.ERROR}
      </div>
      <p className="mt-2 text-sm font-semibold">{message}</p>
    </div>
  );
}
