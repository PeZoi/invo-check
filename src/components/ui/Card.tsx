import React from 'react';
import { cn } from '@/lib/utils/cn';

type CardVariant = 'default' | 'elevated' | 'dark' | 'subtle';

const cardVariantClasses: Record<CardVariant, string> = {
  default:
    'bg-white border border-[#E5E0D5] shadow-[0_1px_2px_rgba(16,24,40,0.04)]',
  elevated:
    'bg-white border border-[#DDD6C7] shadow-[0_4px_16px_-4px_rgba(16,28,46,0.08)]',
  dark:
    'bg-[#0F1C2E] border border-[#1E334D] text-white shadow-[0_8px_24px_-8px_rgba(15,28,46,0.35)]',
  subtle:
    'bg-[#FAF9F5] border border-[#E5E0D5]',
};

export function Card({
  children,
  variant = 'default',
  className,
}: {
  children: React.ReactNode;
  variant?: CardVariant;
  className?: string;
}) {
  return (
    <div className={cn('rounded-xl', cardVariantClasses[variant], className)}>
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  description,
  actions,
  className,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[#ECE8DF]',
        className
      )}
    >
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold text-[#101828] tracking-tight">{title}</h2>
        {description && <p className="text-xs text-[#667085] mt-0.5 leading-relaxed">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function CardContent({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn('p-5', className)}>{children}</div>;
}
