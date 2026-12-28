'use client';

import React, { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Info } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import {
  formatAccountingMonth,
  formatCompactCurrency,
  formatCurrency,
  formatShortMonth,
  getCurrentAccountingMonth,
  getPreviousMonth,
} from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

export interface MonthlyChartDatum {
  month: string;
  totalAfterVat: number;
  totalBeforeVat: number;
  invoiceCount: number;
}

interface MonthlyTrendChartProps {
  data: MonthlyChartDatum[];
  selectedMonth: string;
  onSelectMonth: (month: string) => void;
}

type MetricKey = 'totalAfterVat' | 'invoiceCount';

interface BarShapeProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  index?: number;
  payload?: MonthlyChartDatum & { isEmpty?: boolean; plotValue?: number };
  selectedMonth: string;
  reducedMotion: boolean;
}

const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

function LedgerBarShape({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  index = 0,
  payload,
  selectedMonth,
  reducedMotion,
}: BarShapeProps) {
  if (!payload || width <= 0) return null;

  // Tháng trống: hiện cột nét đứt có chiều cao tối thiểu để nhìn rõ mốc tháng
  if (payload.isEmpty || payload.invoiceCount === 0) {
    const dashedH = 26;
    const baseLineY = y + height;
    const rectY = baseLineY - dashedH;
    return (
      <rect
        x={x + 1}
        y={rectY}
        width={Math.max(2, width - 2)}
        height={dashedH}
        rx={5}
        ry={5}
        fill="transparent"
        stroke="#C7C1B2"
        strokeWidth={1.5}
        strokeDasharray="4 4"
      />
    );
  }

  const isFocused = selectedMonth !== 'ALL' && payload.month === selectedMonth;
  const fill = selectedMonth === 'ALL' ? '#0F5C45' : isFocused ? '#0F5C45' : '#9EB3A9';

  const safeH = Math.max(4, height);
  const safeY = y + height - safeH;
  const bottomY = y + height;

  return (
    <motion.rect
      x={x}
      y={safeY}
      width={width}
      height={safeH}
      rx={6}
      ry={6}
      fill={fill}
      style={{ transformOrigin: `${x + width / 2}px ${bottomY}px` }}
      initial={reducedMotion ? { scaleY: 1 } : { scaleY: 0 }}
      animate={{ scaleY: 1 }}
      transition={{
        duration: reducedMotion ? 0 : 0.5,
        delay: reducedMotion ? 0 : index * 0.05,
        ease: LEDGER_EASE,
      }}
    />
  );
}

export function MonthlyTrendChart({
  data,
  selectedMonth,
  onSelectMonth,
}: MonthlyTrendChartProps) {
  const [metric, setMetric] = useState<MetricKey>('totalAfterVat');
  const prefersReduced = useReducedMotion();

  // Luôn dựng đúng 6 tháng liên tiếp (tháng trống hiện cột nét đứt)
  const sixMonthSeries = useMemo(() => {
    const byMonth = new Map<string, MonthlyChartDatum>();
    for (const d of data) byMonth.set(d.month, d);

    const anchorMonth =
      selectedMonth !== 'ALL'
        ? selectedMonth
        : data.length > 0
          ? data[data.length - 1].month
          : getCurrentAccountingMonth();

    const months: string[] = [];
    let cursor = anchorMonth;
    for (let i = 0; i < 6; i++) {
      months.unshift(cursor);
      cursor = getPreviousMonth(cursor);
    }

    return months.map((m) => {
      const found = byMonth.get(m);
      if (found && found.invoiceCount > 0) {
        return { ...found, isEmpty: false };
      }
      return {
        month: m,
        totalAfterVat: 0,
        totalBeforeVat: 0,
        invoiceCount: 0,
        isEmpty: true,
      };
    });
  }, [data, selectedMonth]);

  const nonEmptyCount = useMemo(
    () => sixMonthSeries.filter((d) => !d.isEmpty).length,
    [sixMonthSeries]
  );

  return (
    <Card className="flex flex-col h-full">
      <CardHeader
        title="Biến động 6 tháng gần nhất"
        description="Bấm vào cột tháng để lọc nhanh. Tháng chưa có hoá đơn hiển thị cột nét đứt."
        actions={
          <div className="inline-flex rounded-[8px] border border-line bg-paper p-0.5 text-[13px]">
            <button
              type="button"
              onClick={() => setMetric('totalAfterVat')}
              className={cn(
                'px-3 py-1 rounded-[6px] font-medium cursor-pointer transition-colors',
                metric === 'totalAfterVat'
                  ? 'bg-surface text-ink shadow-[0_1px_2px_rgb(20_33_28/0.08)]'
                  : 'text-muted hover:text-ink'
              )}
            >
              Giá trị (VNĐ)
            </button>
            <button
              type="button"
              onClick={() => setMetric('invoiceCount')}
              className={cn(
                'px-3 py-1 rounded-[6px] font-medium cursor-pointer transition-colors',
                metric === 'invoiceCount'
                  ? 'bg-surface text-ink shadow-[0_1px_2px_rgb(20_33_28/0.08)]'
                  : 'text-muted hover:text-ink'
              )}
            >
              Số hoá đơn
            </button>
          </div>
        }
      />

      <CardContent className="flex-1 flex flex-col gap-3">
        {nonEmptyCount === 1 && (
          <div className="px-3.5 py-2.5 rounded-[8px] border border-line bg-paper flex items-center gap-2 text-[13px] text-muted">
            <Info className="w-4 h-4 shrink-0 text-ledger" strokeWidth={1.85} />
            <span>
              Mới có dữ liệu 1 tháng — các cột nét đứt sẽ tự lấp đầy khi bạn tải thêm hoá đơn các
              kỳ khác.
            </span>
          </div>
        )}

        <div className="w-full h-[272px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={sixMonthSeries}
              margin={{ top: 12, right: 12, left: 4, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#DCD8CC" />
              <XAxis
                dataKey="month"
                tickFormatter={formatShortMonth}
                tick={{ fontSize: 12, fill: '#55625B' }}
                axisLine={{ stroke: '#DCD8CC' }}
                tickLine={false}
              />
              <YAxis
                width={metric === 'totalAfterVat' ? 76 : 42}
                tickFormatter={(val: number) =>
                  metric === 'totalAfterVat' ? formatCompactCurrency(val) : String(val)
                }
                tick={{ fontSize: 11, fill: '#55625B' }}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip
                cursor={{ fill: '#EFECE3' }}
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const item = payload[0].payload as MonthlyChartDatum & { isEmpty?: boolean };
                  return (
                    <div className="bg-sidebar-bg text-sidebar-fg border border-white/15 rounded-[10px] px-3.5 py-3 text-[12px] shadow-[0_12px_28px_-6px_rgb(0_0_0/0.35)]">
                      <div className="font-semibold text-lime mb-1.5">
                        {formatAccountingMonth(item.month)}
                      </div>
                      {item.isEmpty ? (
                        <div className="text-sidebar-fg/80">Chưa có hoá đơn trong tháng này</div>
                      ) : (
                        <div className="space-y-1 text-sidebar-fg/85">
                          <div className="flex items-center justify-between gap-5">
                            <span>Sau VAT</span>
                            <strong className="font-mono tabular-nums text-sidebar-fg">
                              {formatCurrency(item.totalAfterVat)}
                            </strong>
                          </div>
                          <div className="flex items-center justify-between gap-5">
                            <span>Trước VAT</span>
                            <span className="font-mono tabular-nums">
                              {formatCurrency(item.totalBeforeVat)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-5">
                            <span>Số lượng</span>
                            <span className="font-mono tabular-nums">
                              {item.invoiceCount} hoá đơn
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                }}
              />
              <Bar
                dataKey={metric}
                maxBarSize={44}
                isAnimationActive={false}
                className="cursor-pointer"
                shape={(props: unknown) => (
                  <LedgerBarShape
                    {...(props as Omit<BarShapeProps, 'selectedMonth' | 'reducedMotion'>)}
                    selectedMonth={selectedMonth}
                    reducedMotion={Boolean(prefersReduced)}
                  />
                )}
                onClick={(entry: unknown) => {
                  const rec = entry as { month?: string; payload?: { month?: string } } | null;
                  const monthValue = rec?.month ?? rec?.payload?.month;
                  if (typeof monthValue === 'string') {
                    onSelectMonth(monthValue);
                  }
                }}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
