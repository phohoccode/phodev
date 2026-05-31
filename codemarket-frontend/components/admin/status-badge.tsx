import { formatStatus } from '@/lib/utils';

interface StatusBadgeProps {
  value: string;
}

export function StatusBadge({ value }: StatusBadgeProps) {
  const bg = value === 'approved' || value === 'paid' || value === 'active' || value === 'visible'
    ? 'bg-grass'
    : value === 'pending' || value === 'draft'
      ? 'bg-acid'
      : value === 'blocked' || value === 'rejected' || value === 'cancelled'
        ? 'bg-punch'
        : 'bg-paper';

  const label = formatStatus(value);

  return (
    <span
      className={`inline-flex max-w-full min-w-0 border-2 border-black ${bg} px-2 py-1 text-xs font-black uppercase leading-tight shadow-brutal-sm`}
      title={label}
    >
      {label}
    </span>
  );
}
