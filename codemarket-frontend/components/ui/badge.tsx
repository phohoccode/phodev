import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export function Badge({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        'inline-flex items-center border-2 border-black bg-acid px-2.5 py-1 text-xs font-black uppercase tracking-wide text-black shadow-brutal-sm',
        className,
      )}
      {...props}
    />
  );
}
