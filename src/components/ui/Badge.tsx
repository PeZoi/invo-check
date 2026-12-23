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
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  brand: 'bg-[#EDF4F8] text-[#0F3D5E] border-[#BFD5E5]',
  success: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
  danger: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  warning: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  orange: 'bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]',
  info: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
};

const dotClasses: Record<BadgeTone, string> = {
  neutral: 'bg-slate-500',
  brand: 'bg-[#0F3D5E]',
  success: 'bg-[#059669]',
  danger: 'bg-[#DC2626]',
  warning: 'bg-[#D97706]',
  orange: 'bg-[#EA580C]',
  info: 'bg-[#2563EB]',
};

export function Badge({ children, tone = 'neutral', dot = false, className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium leading-4 whitespace-nowrap',
        toneClasses[tone],
        className
      )}
    >
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', dotClasses[tone])} />}
      {children}
    </span>
  );
}
