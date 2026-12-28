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
    <Card className="flex flex-col h-full">
      <CardHeader
        title="Khách hàng nổi bật"
        description="Xếp hạng theo tổng giá trị thanh toán trong kỳ."
      />
      <CardContent className="flex-1">
        {buyers.length === 0 ? (
          <div className="py-12 text-center text-[13px] text-muted">
            Chưa có dữ liệu khách hàng trong kỳ này.
          </div>
        ) : (
          <div className="space-y-4">
            {buyers.map((buyer, idx) => {
              const share = periodTotal > 0 ? (buyer.totalAmount / periodTotal) * 100 : 0;
              return (
                <div key={buyer.buyerName} className="space-y-2">
                  <div className="flex items-start justify-between gap-3 text-[13px]">
                    <div className="min-w-0">
                      <div
                        className="font-semibold text-ink truncate leading-snug"
                        title={buyer.buyerName}
                      >
                        {buyer.buyerName}
                      </div>
                      <div className="text-[12px] text-muted mt-0.5">
                        <span className="font-mono">{buyer.invoiceCount}</span> hoá đơn ·{' '}
                        <span className="font-mono">{share.toFixed(1)}%</span>
                      </div>
                    </div>
                    <div className="font-mono tabular-nums font-medium text-ink shrink-0">
                      {formatCurrency(buyer.totalAmount)}
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-surface-subtle overflow-hidden">
                    <div
                      className={
                        idx === 0
                          ? 'h-full bg-ledger rounded-full transition-all duration-300'
                          : 'h-full bg-ink/60 rounded-full transition-all duration-300'
                      }
                      style={{ width: `${Math.max(4, Math.min(100, share))}%` }}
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
