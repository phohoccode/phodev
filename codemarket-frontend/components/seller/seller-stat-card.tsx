import { formatCompactCurrency } from '@/lib/utils';

interface SellerStatCardProps {
  label: string;
  value: string | number;
  tone?: 'yellow' | 'blue' | 'pink' | 'green';
}

const tones = {
  yellow: 'bg-acid',
  blue: 'bg-paper',
  pink: 'bg-punch',
  green: 'bg-grass',
};

export function SellerStatCard({ label, value, tone = 'yellow' }: SellerStatCardProps) {
  const rawValue = String(value);
  const numericCurrency = rawValue.match(/[₫đ]/i)
    ? Number(rawValue.replace(/[^\d-]/g, ''))
    : Number.NaN;
  const displayValue = Number.isFinite(numericCurrency)
    ? formatCompactCurrency(numericCurrency)
    : rawValue;

  return (
    <div className="min-w-0 border-2 border-black bg-surface p-4 shadow-brutal">
      <span className={`mb-3 block h-2 w-16 border-2 border-black ${tones[tone]}`} />
      <p className="truncate text-xs font-black uppercase text-black" title={label}>
        {label}
      </p>
      <p
        className="mt-2 min-w-0 break-words text-xl font-black leading-tight tracking-tight text-black tabular-nums sm:text-2xl xl:text-3xl"
        title={rawValue}
      >
        {displayValue}
      </p>
    </div>
  );
}
