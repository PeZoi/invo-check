'use client';

import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import {
  formatAccountingMonth,
  formatCompactCurrency,
  formatCurrency,
  formatShortMonth,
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

export function MonthlyTrendChart({
  data,
  selectedMonth,
  onSelectMonth,
}: MonthlyTrendChartProps) {
  const [metric, setMetric] = useState<MetricKey>('totalAfterVat');

  return (
    <Card className="flex flex-col">
      <CardHeader
        title="Biến động hoá đơn theo tháng"
        description="Bấm vào cột của một tháng để lọc nhanh số liệu tháng đó."
        actions={
          <div className="inline-flex rounded-lg border border-[#E5E0D5] bg-[#F5F3EE] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMetric('totalAfterVat')}
              className={cn(
                'px-3 py-1 rounded-md font-medium cursor-pointer transition-all',
                metric === 'totalAfterVat'
                  ? 'bg-white text-[#102A43] shadow-[0_1px_2px_rgba(16,24,40,0.08)]'
                  : 'text-[#667085] hover:text-[#101828]'
              )}
            >
              Giá trị (VNĐ)
            </button>
            <button
              type="button"
              onClick={() => setMetric('invoiceCount')}
              className={cn(
                'px-3 py-1 rounded-md font-medium cursor-pointer transition-all',
                metric === 'invoiceCount'
                  ? 'bg-white text-[#102A43] shadow-[0_1px_2px_rgba(16,24,40,0.08)]'
                  : 'text-[#667085] hover:text-[#101828]'
              )}
            >
              Số hoá đơn
            </button>
          </div>
        }
      />

      <CardContent className="flex-1">
        {data.length === 0 ? (
          <div className="h-[296px] flex items-center justify-center text-xs text-[#667085]">
            Chưa có dữ liệu hoá đơn để vẽ biểu đồ.
          </div>
        ) : (
          <div className="w-full h-[296px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data}
                margin={{ top: 12, right: 12, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ECE8DF" />
                <XAxis
                  dataKey="month"
                  tickFormatter={formatShortMonth}
                  tick={{ fontSize: 12, fill: '#667085' }}
                  axisLine={{ stroke: '#E5E0D5' }}
                  tickLine={false}
                />
                <YAxis
                  width={metric === 'totalAfterVat' ? 76 : 42}
                  tickFormatter={(val: number) =>
                    metric === 'totalAfterVat' ? formatCompactCurrency(val) : String(val)
                  }
                  tick={{ fontSize: 11, fill: '#667085' }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  cursor={{ fill: '#F5F3EE' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const item = payload[0].payload as MonthlyChartDatum;
                    return (
                      <div className="bg-[#0F1C2E] text-white border border-[#1E334D] rounded-xl px-3.5 py-3 text-xs shadow-[0_12px_28px_-6px_rgba(15,28,46,0.35)]">
                        <div className="font-semibold text-[#FCD34D] mb-2">
                          {formatAccountingMonth(item.month)}
                        </div>
                        <div className="space-y-1.5 text-slate-300">
                          <div className="flex items-center justify-between gap-5">
                            <span>Sau VAT</span>
                            <strong className="font-mono tabular-nums text-white">
                              {formatCurrency(item.totalAfterVat)}
                            </strong>
                          </div>
                          <div className="flex items-center justify-between gap-5">
                            <span>Tiền hàng</span>
                            <span className="font-mono tabular-nums text-slate-200">
                              {formatCurrency(item.totalBeforeVat)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-5">
                            <span>Số lượng</span>
                            <span className="font-mono tabular-nums text-slate-200">
                              {item.invoiceCount} hoá đơn
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey={metric}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={44}
                  className="cursor-pointer"
                  onClick={(entry: unknown) => {
                    const rec = entry as { month?: string; payload?: { month?: string } } | null;
                    const monthValue = rec?.month ?? rec?.payload?.month;
                    if (typeof monthValue === 'string') {
                      onSelectMonth(monthValue);
                    }
                  }}
                >
                  {data.map((entry) => {
                    const isFocused = selectedMonth !== 'ALL' && entry.month === selectedMonth;
                    const fill =
                      selectedMonth === 'ALL'
                        ? '#102A43'
                        : isFocused
                          ? '#B45309'
                          : '#D6D0C4';
                    return <Cell key={entry.month} fill={fill} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
