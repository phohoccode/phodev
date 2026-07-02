export function UnreadBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  const label = count > 99 ? "99+" : String(count);

  return (
    <span className="grid min-h-6 min-w-6 place-items-center border-2 border-black bg-punch px-1 text-xs font-black leading-none text-black shadow-[2px_2px_0_#000]">
      {label}
    </span>
  );
}
