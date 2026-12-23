'use client';

import React, { useMemo } from 'react';
import { Calendar } from 'lucide-react';
import { formatAccountingMonth } from '@/lib/utils/format';
import { Select, type SelectOption } from '@/components/ui/Select';
import { cn } from '@/lib/utils/cn';

interface MonthSelectorProps {
  value: string;
  onChange: (value: string) => void;
  months: string[];
  allowAll?: boolean;
  className?: string;
}

export function MonthSelector({
  value,
  onChange,
  months,
  allowAll = true,
  className,
}: MonthSelectorProps) {
  const options = useMemo<SelectOption[]>(() => {
    const list: SelectOption[] = [];
    if (allowAll) {
      list.push({
        value: 'ALL',
        label: 'Tất cả các tháng',
      });
    }
    for (const m of months) {
      list.push({
        value: m,
        label: formatAccountingMonth(m),
      });
    }
    return list;
  }, [months, allowAll]);

  return (
    <Select
      value={value}
      onChange={onChange}
      options={options}
      ariaLabel="Chọn kỳ tháng"
      align="right"
      minMenuWidth={190}
      leadingIcon={<Calendar className="w-4 h-4" strokeWidth={1.75} />}
      className={cn('w-auto min-w-[168px]', className)}
      searchPlaceholder="Tìm kỳ tháng..."
    />
  );
}
