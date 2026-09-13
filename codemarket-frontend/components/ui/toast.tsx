'use client';

import { cn } from '@/lib/utils';

interface ToastProps {
  message: string;
  type?: 'success' | 'error' | 'warning' | 'info';
  zIndex?: number;
}

export function Toast({ message, type = 'info', zIndex }: ToastProps) {
  if (!message) return null;

  return (
    <div
      className={cn(
        'fixed bottom-4 right-4 z-50 max-w-sm border-2 border-black px-4 py-3 text-sm font-black text-black shadow-brutal-lg',
        type === 'success' && 'bg-grass',
        type === 'error' && 'bg-punch',
        type === 'warning' && 'bg-acid',
        type === 'info' && 'bg-cyber',
      )}
      style={zIndex ? { zIndex } : undefined}
      role="status"
    >
      {message}
    </div>
  );
}
