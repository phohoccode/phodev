type AdminLoadingStateProps = {
  label?: string;
};

export function AdminLoadingState({
  label = "ĐANG TẢI DỮ LIỆU...",
}: AdminLoadingStateProps) {
  return (
    <div
      className="border-2 border-black bg-white p-6 shadow-[4px_4px_0_#000]"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <p className="animate-pulse text-base font-black uppercase tracking-wide text-black">
        {label}
      </p>
    </div>
  );
}
