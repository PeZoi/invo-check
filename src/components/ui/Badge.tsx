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
  neutral: 'bg-[#F3F1EB] text-[#475467] border-[#E5E0D5]',
  brand: 'bg-[#EEF3F7] text-[#102A43] border-[#C5D6E6]',
  success: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
  danger: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
  warning: 'bg-[#FEF7EC] text-[#92400E] border-[#FDE68A]',
  orange: 'bg-[#FFF7ED] text-[#9A3412] border-[#FED7AA]',
  info: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
};

const dotClasses: Record<BadgeTone, string> = {
  neutral: 'bg-[#667085]',
  brand: 'bg-[#102A43]',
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
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium leading-4 whitespace-nowrap',
        toneClasses[tone],
        className
      )}
    >
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', dotClasses[tone])} />}
      {children}
    </span>
  );
}
