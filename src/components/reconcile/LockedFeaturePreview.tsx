'use client';

import React from 'react';
import { Crown, Lock } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface LockedFeaturePreviewProps {
  variant: 'table' | 'excel';
  onOpenUpgrade: () => void;
}

// Dữ liệu giả minh hoạ viết cứng — TUYỆT ĐỐI KHÔNG render dữ liệu thật sau lớp mờ (mục 7)
const MOCK_TABLE_ROWS = [
  { no: '00008412', buyer: 'Công ty TNHH Minh An', owner: 'An', pdf: '12.400.000 ₫', excel: '12.400.000 ₫', status: 'Khớp' },
  { no: '00008413', buyer: 'Công ty CP Phú Thịnh', owner: 'Lan', pdf: '9.850.000 ₫', excel: '9.850.000 ₫', status: 'Nhầm người' },
  { no: '00008414', buyer: 'Công ty TNHH Nam Việt', owner: 'An', pdf: '6.320.000 ₫', excel: '6.140.000 ₫', status: 'Lệch -180.000 ₫' },
  { no: '00008415', buyer: 'Công ty CP Hoàng Long', owner: '—', pdf: '4.900.000 ₫', excel: '—', status: 'Thiếu trên Excel' },
  { no: '00008416', buyer: 'Công ty TNHH Tân Phát', owner: 'An', pdf: '15.200.000 ₫', excel: '15.200.000 ₫', status: 'Khớp' },
];

const MOCK_EXCEL_ROWS = [
  { row: 9, no: '00008412', customer: 'Cty Minh An', kd: 'An', beforeVat: '11.481.481', afterVat: '12.400.000', tone: 'bg-ledger-soft/50' },
  { row: 10, no: '00008413', customer: 'Cty Phú Thịnh', kd: 'Lan', beforeVat: '9.120.370', afterVat: '9.850.000', tone: 'bg-stamp-soft/50' },
  { row: 11, no: '00008414', customer: 'Cty Nam Việt', kd: 'An', beforeVat: '5.685.185', afterVat: '6.140.000', tone: 'bg-amber-soft/55' },
  { row: 12, no: '00008416', customer: 'Cty Tân Phát', kd: 'An', beforeVat: '14.074.074', afterVat: '15.200.000', tone: 'bg-ledger-soft/50' },
  { row: 13, no: '00008419', customer: 'Cty Đông Á', kd: 'An', beforeVat: '3.200.000', afterVat: '3.456.000', tone: 'bg-blue-soft/50' },
];

export function LockedFeaturePreview({
  variant,
  onOpenUpgrade,
}: LockedFeaturePreviewProps) {
  const isExcel = variant === 'excel';

  return (
    <div className="relative rounded-[12px] border border-line bg-surface overflow-hidden">
      {/* Khung minh hoạ bằng dữ liệu giả bị làm mờ */}
      <div
        aria-hidden="true"
        className="select-none pointer-events-none blur-[5px] opacity-75 p-4"
      >
        {isExcel ? (
          <table className="w-full text-left border-collapse text-[13px] font-mono">
            <thead>
              <tr className="bg-paper border-b border-line text-muted text-[11px]">
                <th className="py-2.5 px-3 border-r border-line">Dòng</th>
                <th className="py-2.5 px-3 border-r border-line">Số HĐ</th>
                <th className="py-2.5 px-3 border-r border-line">Khách hàng</th>
                <th className="py-2.5 px-3 border-r border-line">Khách hàng của KD</th>
                <th className="py-2.5 px-3 border-r border-line text-right">Trước VAT</th>
                <th className="py-2.5 px-3 text-right">Sau VAT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {MOCK_EXCEL_ROWS.map((r) => (
                <tr key={r.row} className={r.tone}>
                  <td className="py-2.5 px-3 border-r border-line text-muted">#{r.row}</td>
                  <td className="py-2.5 px-3 border-r border-line font-semibold">{r.no}</td>
                  <td className="py-2.5 px-3 border-r border-line font-sans">{r.customer}</td>
                  <td className="py-2.5 px-3 border-r border-line font-sans">{r.kd}</td>
                  <td className="py-2.5 px-3 border-r border-line text-right">{r.beforeVat}</td>
                  <td className="py-2.5 px-3 text-right font-semibold">{r.afterVat}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="bg-paper border-b border-line text-muted text-[12px]">
                <th className="py-2.5 px-4">Số HĐ</th>
                <th className="py-2.5 px-4">Đơn vị mua</th>
                <th className="py-2.5 px-4">KD trên Excel</th>
                <th className="py-2.5 px-4 text-right">Tiền PDF</th>
                <th className="py-2.5 px-4 text-right">Tiền Excel</th>
                <th className="py-2.5 px-4">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {MOCK_TABLE_ROWS.map((r) => (
                <tr key={r.no}>
                  <td className="py-3 px-4 font-mono font-semibold">{r.no}</td>
                  <td className="py-3 px-4">{r.buyer}</td>
                  <td className="py-3 px-4">{r.owner}</td>
                  <td className="py-3 px-4 text-right font-mono">{r.pdf}</td>
                  <td className="py-3 px-4 text-right font-mono">{r.excel}</td>
                  <td className="py-3 px-4 font-medium">{r.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Lớp phủ mờ + thẻ mở khoá bằng Pro */}
      <div className="absolute inset-0 bg-paper/60 backdrop-blur-[3px] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-[16px] border border-line-strong bg-surface p-6 text-center shadow-[0_16px_40px_-12px_rgb(20_33_28/0.22)] space-y-3.5">
          <div className="w-12 h-12 mx-auto rounded-full bg-sidebar-bg text-lime flex items-center justify-center">
            <Lock className="w-5 h-5" strokeWidth={2} />
          </div>
          <div className="space-y-1">
            <h3 className="text-[17px] font-semibold text-ink">
              {isExcel
                ? 'Sheet Excel gốc dành cho gói Pro'
                : 'Chế độ xem Dạng bảng dành cho gói Pro'}
            </h3>
            <p className="text-[13px] text-muted leading-relaxed">
              {isExcel
                ? 'Xem toàn bộ các dòng gốc của bảng kế toán tô màu theo lỗi đối chiếu. Bạn vẫn xem đủ mọi sai lệch ở tab Dải đối chiếu.'
                : 'So sánh nhiều cột song song, sắp xếp và lọc chi tiết từng dòng. Bạn vẫn xem đủ mọi sai lệch ở tab Dải đối chiếu.'}
            </p>
          </div>
          <div className="pt-1">
            <Button variant="primary" size="md" onClick={onOpenUpgrade}>
              <Crown className="w-4 h-4" strokeWidth={1.9} />
              Mở bằng Pro
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
