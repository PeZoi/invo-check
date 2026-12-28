import React from 'react';
import { cn } from '@/lib/utils/cn';

export type BadgeTone = 'neutral' | 'brand' | 'success' | 'danger' | 'warning' | 'orange' | 'info';

interface BadgeProps {
  children: React.ReactNode;
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
}

const toneClasses: Record<BadgeTone, string> = {
  neutral: 'bg-surface-subtle text-muted border-line',
  brand: 'bg-ledger-soft text-ledger border-ledger-border',
  success: 'bg-ledger-soft text-ledger border-ledger-border',
  danger: 'bg-stamp-soft text-stamp border-stamp-border',
  warning: 'bg-amber-soft text-amber border-amber-border',
  orange: 'bg-rust-soft text-rust border-rust-border',
  info: 'bg-blue-soft text-blue border-blue-border',
};

const dotClasses: Record<BadgeTone, string> = {
  neutral: 'bg-muted',
  brand: 'bg-ledger',
  success: 'bg-ledger',
  danger: 'bg-stamp',
  warning: 'bg-amber',
  orange: 'bg-rust',
  info: 'bg-blue',
};

export function Badge({ children, tone = 'neutral', dot = false, className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 text-[12px] font-semibold leading-4 whitespace-nowrap',
        toneClasses[tone],
        className
      )}
    >
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', dotClasses[tone])} />}
      {children}
    </span>
  );
}
