import React from 'react';
import { cn } from '@/lib/utils/cn';

type CardVariant = 'default' | 'elevated' | 'dark' | 'subtle';

const cardVariantClasses: Record<CardVariant, string> = {
  default: 'bg-surface border border-line shadow-[0_1px_2px_rgb(20_33_28/0.04)]',
  elevated: 'bg-surface border border-line-strong shadow-[0_8px_24px_-12px_rgb(20_33_28/0.12)]',
  dark: 'bg-ink border border-ink text-surface shadow-[0_12px_28px_-12px_rgb(20_33_28/0.28)]',
  subtle: 'bg-paper border border-line',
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
    <div className={cn('rounded-[12px]', cardVariantClasses[variant], className)}>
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
        'flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-line',
        className
      )}
    >
      <div className="min-w-0">
        <h2 className="app-card-title">{title}</h2>
        {description && <p className="app-subtext mt-0.5">{description}</p>}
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
