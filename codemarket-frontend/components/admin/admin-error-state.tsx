import { Button } from "@/components/ui/button";
import { RefreshCw } from "lucide-react";

type AdminErrorStateProps = {
  message?: string;
  retryText?: string;
  onRetry?: () => void;
};

export function AdminErrorState({
  message = "Không thể tải nội dung. Vui lòng thử lại.",
  retryText = "Thử lại",
  onRetry,
}: AdminErrorStateProps) {
  return (
    <div className="neo-card bg-white p-6">
      <p className="font-black uppercase text-black">{message}</p>
      {onRetry ? (
        <Button
          type="button"
          variant="yellow"
          className="mt-4"
          onClick={onRetry}
        >
          <RefreshCw aria-hidden="true" className="h-4 w-4 shrink-0" />
          {retryText}
        </Button>
      ) : null}
    </div>
  );
}
