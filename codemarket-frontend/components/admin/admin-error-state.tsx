import { Button } from "@/components/ui/button";

type AdminErrorStateProps = {
  message?: string;
  retryText?: string;
  onRetry?: () => void;
};

export function AdminErrorState({
  message = "KHÔNG THỂ TẢI DỮ LIỆU. VUI LÒNG THỬ LẠI.",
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
          {retryText}
        </Button>
      ) : null}
    </div>
  );
}
