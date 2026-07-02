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
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatarUrl}
          alt={name ?? "Avatar"}
          className="h-full w-full object-cover"
          onError={(event) => {
            event.currentTarget.style.display = "none";
          }}
        />
      ) : (
        initial
      )}
    </div>
  );
}
