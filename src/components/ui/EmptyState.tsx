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
        'flex flex-col items-center justify-center text-center py-14 px-6',
        className
      )}
    >
      <div className="w-12 h-12 rounded-xl border border-[#E5E0D5] bg-[#FAF9F5] text-[#102A43] flex items-center justify-center mb-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        {icon}
      </div>
      <h3 className="text-[15px] font-semibold text-[#101828] tracking-tight">{title}</h3>
      <p className="text-xs text-[#667085] max-w-md mt-1.5 leading-relaxed">{description}</p>
      {actions && <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">{actions}</div>}
    </div>
  );
}
