import { formatCurrency } from '@/lib/utils';

export function PriceTag({ value }: { value: number }) {
  return (
    <span className="inline-flex border-2 border-black bg-acid px-3 py-1 text-lg font-black text-black shadow-brutal-sm">
      {formatCurrency(value)}
    </span>
  );
}
