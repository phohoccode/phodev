import { formatCurrency } from '@/lib/utils';

export function PriceTag({ value }: { value: number }) {
  const formatted = formatCurrency(value);

  return (
    <span
      className="inline-flex max-w-full min-w-0 truncate border-2 border-black bg-acid px-2.5 py-1 text-sm font-black leading-tight tracking-tight text-black shadow-brutal-sm tabular-nums sm:px-3 sm:text-base lg:text-lg"
      title={formatted}
    >
      {formatted}
    </span>
  );
}
