'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { RollingNumber } from '@/components/ui/RollingNumber';
import { cn } from '@/lib/utils/cn';

interface AdminKpiCardProps {
  label: string;
  value: number;
  formatter: (n: number) => string;
  subtext?: string;
  href: string;
  tone?: 'default' | 'ledger' | 'amber' | 'stamp';
}

/**
 * Thẻ số tổng quan: đếm lên 500ms (tôn trọng prefers-reduced-motion),
 * bấm trực tiếp vào thẻ để mở danh sách đã lọc tương ứng.
 */
export function AdminKpiCard({
  label,
  value,
  formatter,
  subtext,
  href,
  tone = 'default',
}: AdminKpiCardProps) {
  const [animatedValue, setAnimatedValue] = useState(0);

  useEffect(() => {
    setAnimatedValue(value);
  }, [value]);

  const valueToneClass =
    tone === 'ledger'
      ? 'text-ledger'
      : tone === 'amber'
        ? 'text-amber'
        : tone === 'stamp'
          ? 'text-stamp'
          : 'text-ink';

  return (
    <Link
      href={href}
      className="group block rounded-[12px] border border-line bg-surface p-5 shadow-[0_1px_2px_rgb(20_33_28/0.04)] hover:border-line-strong hover:bg-surface/90 transition-colors"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[12px] font-semibold text-muted">{label}</span>
        <ArrowUpRight className="w-4 h-4 text-muted group-hover:text-ledger group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
      </div>

      <div className={cn('mt-2 app-kpi-num truncate', valueToneClass)}>
        <RollingNumber value={animatedValue} duration={0.5} formatter={formatter} />
      </div>

      {subtext && (
        <p className="mt-1.5 text-[12px] text-muted truncate">{subtext}</p>
      )}
    </Link>
  );
}
