import React from 'react';
import { cn } from '@/lib/utils/cn';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  actions?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  actions,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center py-12 px-5',
        className
      )}
    >
      <div className="w-12 h-12 rounded-[12px] border border-line bg-paper text-ledger flex items-center justify-center mb-4">
        {icon}
      </div>
      <h3 className="app-card-title">{title}</h3>
      <p className="app-subtext max-w-md mt-1.5">{description}</p>
      {actions && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">{actions}</div>
      )}
    </div>
  );
}
