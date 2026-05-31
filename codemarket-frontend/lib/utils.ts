import { clsx, type ClassValue } from 'clsx';

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function formatCurrency(value: number) {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value);
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export const neo = {
  card: 'neo-card',
  cardHover: 'neo-card neo-card-hover',
  panel: 'neo-panel',
  focus:
    'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-punch focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
};
