import { ImageWithLoading } from "@/components/ui/image-with-loading";
import { cn } from "@/lib/utils";

export function ChatAvatar({
  name,
  avatarUrl,
  className,
}: {
  name?: string | null;
  avatarUrl?: string | null;
  className?: string;
}) {
  const initial = name?.trim()?.charAt(0)?.toUpperCase() || "C";

  return (
    <div
      className={cn(
        "grid h-12 w-12 shrink-0 place-items-center overflow-hidden border-2 border-black bg-acid text-base font-black uppercase text-black shadow-brutal-sm",
        className,
      )}
    >
      {avatarUrl ? (
        <ImageWithLoading
          src={avatarUrl}
          alt={name ?? "Avatar"}
          wrapperClassName="h-full w-full bg-acid"
          className="h-full w-full object-cover"
          fallbackContent={initial}
        />
      ) : (
        initial
      )}
    </div>
  );
}
