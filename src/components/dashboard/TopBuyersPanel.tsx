'use client';

import React from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { formatCurrency } from '@/lib/utils/format';

export interface TopBuyerItem {
  buyerName: string;
  invoiceCount: number;
  totalAmount: number;
}

interface TopBuyersPanelProps {
  buyers: TopBuyerItem[];
  periodTotal: number;
}

export function TopBuyersPanel({ buyers, periodTotal }: TopBuyersPanelProps) {
  return (
    <Card className="flex flex-col">
      <CardHeader
        title="Khách hàng nổi bật"
        description="Xếp hạng theo tổng giá trị thanh toán trong kỳ."
      />
      <CardContent className="flex-1">
        {buyers.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">
            Chưa có dữ liệu khách hàng trong kỳ này.
          </div>
        ) : (
          <div className="space-y-4">
            {buyers.map((buyer, idx) => {
              const share = periodTotal > 0 ? (buyer.totalAmount / periodTotal) * 100 : 0;
              return (
                <div key={buyer.buyerName} className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div
                        className="font-medium text-slate-900 truncate"
                        title={buyer.buyerName}
                      >
                        <span className="font-mono text-slate-400 mr-1.5">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        {buyer.buyerName}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 pl-5">
                        {buyer.invoiceCount} hoá đơn · {share.toFixed(1)}%
                      </div>
                    </div>
                    <div className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                      {formatCurrency(buyer.totalAmount)}
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-[#0F3D5E] rounded-full"
                      style={{ width: `${Math.max(3, Math.min(100, share))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
