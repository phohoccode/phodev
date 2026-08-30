export default function TopSellersLoading() {
  return (
    <main className="mx-auto max-w-[90rem] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
      <div className="neo-panel h-44 animate-pulse bg-zinc-200" />
      <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className="neo-card h-64 animate-pulse bg-zinc-200"
          />
        ))}
      </div>
    </main>
  );
}
