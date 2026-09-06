export function LoadingSkeleton() {
  return (
    <div
      className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3"
      aria-busy="true"
      aria-label="Đang tải danh sách sản phẩm..."
    >
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="neo-card p-4">
          <div className="h-40 animate-pulse border-2 border-black bg-paper" />
          <div className="mt-4 h-5 w-2/3 animate-pulse border-2 border-black bg-acid" />
          <div className="mt-3 h-4 w-full animate-pulse border-2 border-black bg-white" />
          <div className="mt-2 h-4 w-3/4 animate-pulse border-2 border-black bg-white" />
        </div>
      ))}
    </div>
  );
}
