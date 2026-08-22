export default function ProductDetailLoading() {
  return (
    <main
      className="mx-auto max-w-[90rem] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8"
      aria-label="Đang tải sản phẩm"
    >
      <div className="h-6 w-36 animate-pulse border-2 border-black bg-paper" />

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="grid gap-6">
          <div className="neo-card bg-white p-4">
            <div className="aspect-[16/9] animate-pulse border-2 border-black bg-paper" />
          </div>
          <div className="neo-panel bg-white p-6">
            <div className="h-7 w-2/3 animate-pulse border-2 border-black bg-acid" />
            <div className="mt-5 h-4 w-full animate-pulse border-2 border-black bg-paper" />
            <div className="mt-3 h-4 w-5/6 animate-pulse border-2 border-black bg-paper" />
            <div className="mt-6 grid grid-cols-3 gap-4">
              {Array.from({ length: 3 }).map((_, index) => (
                <div
                  key={index}
                  className="h-20 animate-pulse border-2 border-black bg-white shadow-brutal-sm"
                />
              ))}
            </div>
          </div>
        </div>

        <aside className="h-96 animate-pulse border-2 border-black bg-white shadow-brutal" />
      </div>
    </main>
  );
}
