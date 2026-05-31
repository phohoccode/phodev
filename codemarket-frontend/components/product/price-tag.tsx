import { formatCurrency } from '@/lib/utils';

export function PriceTag({ value }: { value: number }) {
  const formatted = formatCurrency(value);

  return (
    <span
      className="inline-flex max-w-full min-w-0 truncate border-2 border-black bg-acid px-3 py-1 text-base font-black leading-tight tracking-tight text-black shadow-brutal-sm tabular-nums sm:text-lg"
      title={formatted}
    >
      {formatted}
    </span>
  );
}
