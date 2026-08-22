import { LoadingSkeleton } from "@/components/common/loading-skeleton";

export default function SellerDetailLoading() {
  return (
    <main
      className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8"
      aria-label="Đang tải gian hàng"
    >
      <section className="neo-panel bg-paper p-6">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4">
            <div className="h-20 w-20 animate-pulse border-2 border-black bg-acid shadow-brutal" />
            <div className="grid flex-1 gap-3">
              <div className="h-4 w-24 animate-pulse border-2 border-black bg-white" />
              <div className="h-8 w-56 max-w-full animate-pulse border-2 border-black bg-white" />
              <div className="h-4 w-72 max-w-full animate-pulse border-2 border-black bg-white" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {Array.from({ length: 3 }).map((_, index) => (
              <div
                key={index}
                className="h-16 w-20 animate-pulse border-2 border-black bg-white shadow-brutal-sm"
              />
            ))}
          </div>
        </div>
      </section>

      <div className="my-6 h-24 animate-pulse border-2 border-black bg-white shadow-brutal" />
      <LoadingSkeleton />
    </main>
  );
}
