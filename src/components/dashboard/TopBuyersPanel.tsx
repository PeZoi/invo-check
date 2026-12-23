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
          <div className="py-12 text-center text-xs text-[#667085]">
            Chưa có dữ liệu khách hàng trong kỳ này.
          </div>
        ) : (
          <div className="space-y-4">
            {buyers.map((buyer, idx) => {
              const share = periodTotal > 0 ? (buyer.totalAmount / periodTotal) * 100 : 0;
              return (
                <div key={buyer.buyerName} className="space-y-2">
                  <div className="flex items-start justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div
                        className="font-semibold text-[#101828] truncate leading-snug"
                        title={buyer.buyerName}
                      >
                        {buyer.buyerName}
                      </div>
                      <div className="text-[11px] text-[#667085] mt-0.5">
                        {buyer.invoiceCount} hoá đơn · chiếm {share.toFixed(1)}%
                      </div>
                    </div>
                    <div className="font-mono tabular-nums font-semibold text-[#101828] shrink-0">
                      {formatCurrency(buyer.totalAmount)}
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#F0EDE6] overflow-hidden">
                    <div
                      className={
                        idx === 0
                          ? 'h-full bg-[#B45309] rounded-full transition-all duration-300'
                          : 'h-full bg-[#102A43] rounded-full transition-all duration-300'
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
