'use client';

import React from 'react';
import { useAppData } from '@/context/AppDataContext';
import { MonthSelector } from './MonthSelector';
import { cn } from '@/lib/utils/cn';

interface PageHeaderProps {
  title: string;
  description?: React.ReactNode;
  showMonthSelector?: boolean;
  allowAllMonths?: boolean;
  actions?: React.ReactNode;
  className?: string;
}

/**
 * Thanh tiêu đề duy nhất cho mỗi trang:
 * Tiêu đề (28/36px, weight 600) nằm cùng hàng với chọn kỳ và nút hành động chính.
 * Nằm trong flow chuẩn (không sticky) nên không bao giờ đè lên nội dung khi cuộn.
 */
export function PageHeader({
  title,
  description,
  showMonthSelector = true,
  allowAllMonths = true,
  actions,
  className,
}: PageHeaderProps) {
  const { selectedMonth, setSelectedMonth, availableMonths } = useAppData();

  return (
    <header
      className={cn(
        'flex flex-col gap-4 pb-5 border-b border-line lg:flex-row lg:items-center lg:justify-between',
        className
      )}
    >
      <div className="min-w-0">
        <h1 className="app-page-title truncate">{title}</h1>
        {description && <div className="app-subtext mt-1">{description}</div>}
      </div>

      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
        {showMonthSelector && (
          <MonthSelector
            value={selectedMonth}
            onChange={setSelectedMonth}
            months={availableMonths}
            allowAll={allowAllMonths}
          />
        )}
        {actions}
      </div>
    </header>
  );
}
