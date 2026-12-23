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
          <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMetric('totalAfterVat')}
              className={cn(
                'px-2.5 py-1 rounded font-medium cursor-pointer transition-colors',
                metric === 'totalAfterVat'
                  ? 'bg-white text-[#0F3D5E] border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              Giá trị (VNĐ)
            </button>
            <button
              type="button"
              onClick={() => setMetric('invoiceCount')}
              className={cn(
                'px-2.5 py-1 rounded font-medium cursor-pointer transition-colors',
                metric === 'invoiceCount'
                  ? 'bg-white text-[#0F3D5E] border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              Số hoá đơn
            </button>
          </div>
        }
      />

      <CardContent className="flex-1">
        {data.length === 0 ? (
          <div className="h-[290px] flex items-center justify-center text-xs text-slate-500">
            Chưa có dữ liệu hoá đơn để vẽ biểu đồ.
          </div>
        ) : (
          <div className="w-full h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data}
                margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="month"
                  tickFormatter={formatShortMonth}
                  tick={{ fontSize: 12, fill: '#64748B' }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  width={metric === 'totalAfterVat' ? 76 : 42}
                  tickFormatter={(val: number) =>
                    metric === 'totalAfterVat' ? formatCompactCurrency(val) : String(val)
                  }
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const item = payload[0].payload as MonthlyChartDatum;
                    return (
                      <div className="bg-white border border-slate-200 rounded-md px-3 py-2.5 text-xs">
                        <div className="font-semibold text-slate-900 mb-1.5">
                          {formatAccountingMonth(item.month)}
                        </div>
                        <div className="space-y-1 text-slate-600">
                          <div className="flex items-center justify-between gap-4">
                            <span>Sau VAT:</span>
                            <strong className="font-mono tabular-nums text-slate-900">
                              {formatCurrency(item.totalAfterVat)}
                            </strong>
                          </div>
                          <div className="flex items-center justify-between gap-4">
                            <span>Tiền hàng:</span>
                            <span className="font-mono tabular-nums text-slate-800">
                              {formatCurrency(item.totalBeforeVat)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4">
                            <span>Số lượng:</span>
                            <span className="font-mono tabular-nums text-slate-800">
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
                  radius={[3, 3, 0, 0]}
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
                    const isSelected =
                      selectedMonth === 'ALL' || entry.month === selectedMonth;
                    return (
                      <Cell
                        key={entry.month}
                        fill={isSelected ? '#0F3D5E' : '#94A3B8'}
                      />
                    );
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
