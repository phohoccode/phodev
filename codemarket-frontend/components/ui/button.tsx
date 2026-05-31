import type { ButtonHTMLAttributes } from 'react';
import { cn, neo } from '@/lib/utils';

type ButtonVariant = 'primary' | 'secondary' | 'yellow' | 'pink' | 'ghost';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-cyber text-black hover:bg-acid',
  secondary: 'bg-white text-black hover:bg-cyber',
  yellow: 'bg-acid text-black hover:bg-white',
  pink: 'bg-punch text-black hover:bg-acid',
  ghost: 'bg-paper text-black hover:bg-white',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
}

export function buttonClassName(variant: ButtonVariant = 'primary', className?: string) {
  return cn(
    'inline-flex h-12 items-center justify-center gap-2 border-2 border-black px-4 text-sm font-black uppercase tracking-wide shadow-brutal transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-brutal-lg active:translate-x-0.5 active:translate-y-0.5 active:shadow-brutal-sm disabled:cursor-not-allowed disabled:opacity-60',
    variants[variant],
    neo.focus,
    className,
  );
}

export function Button({ className, variant = 'primary', ...props }: ButtonProps) {
  return <button className={buttonClassName(variant, className)} {...props} />;
}
