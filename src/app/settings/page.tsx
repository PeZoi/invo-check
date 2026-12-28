'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import type { AmountCompareMode } from '@/types/invoice';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { downloadBackupExcel, parseBackupExcel } from '@/lib/storage/backup';

export default function SettingsPage() {
  const {
    hydrated,
    invoices,
    settings,
    reconciliationHistory,
    updateSettings,
    importBackup,
    resetAllData,
  } = useAppData();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [ownerNamesText, setOwnerNamesText] = useState('');
  const [preferredOwnerColumn, setPreferredOwnerColumn] = useState('');
  const [compareMode, setCompareMode] = useState<AmountCompareMode>('after_vat');
  const [tolerance, setTolerance] = useState('1');
  const [checkAmountMismatch, setCheckAmountMismatch] = useState(true);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hydrated) return;
    setOwnerNamesText(settings.defaultOwnerNames.join(', '));
    setPreferredOwnerColumn(settings.preferredOwnerColumn);
    setCompareMode(settings.amountCompareMode);
    setTolerance(String(settings.amountTolerance));
    setCheckAmountMismatch(settings.checkAmountMismatch);
  }, [hydrated, settings]);

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedOwners = ownerNamesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedTolerance = Math.max(0, Number.parseInt(tolerance, 10) || 0);

    updateSettings({
      defaultOwnerNames: parsedOwners,
      preferredOwnerColumn: preferredOwnerColumn.trim() || 'Khách hàng của KD',
      amountCompareMode: compareMode,
      amountTolerance: parsedTolerance,
      checkAmountMismatch,
    });
    setNotice('Đã lưu cấu hình đối chiếu mặc định.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setNotice(null);

    try {
      const payload = await parseBackupExcel(file);
      importBackup(payload, restoreMode);
      const historyNote =
        payload.reconciliationHistory.length > 0
          ? ` và ${payload.reconciliationHistory.length} lịch sử đối chiếu`
          : '';
      setNotice(
        `Đã khôi phục thành công ${payload.invoices.length} hoá đơn${historyNote} từ file Excel (${
          restoreMode === 'replace' ? 'Ghi đè toàn bộ' : 'Gộp thêm dữ liệu mới'
        }).`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'File sao lưu Excel không hợp lệ.'
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleReset = () => {
    if (
      !window.confirm(
        'CẢNH BÁO: Toàn bộ hoá đơn, lịch sử đối chiếu và cài đặt trong localStorage sẽ bị xóa vĩnh viễn. Bạn chắc chắn muốn tiếp tục?'
      )
    ) {
      return;
    }
    resetAllData();
    setNotice('Đã xóa toàn bộ dữ liệu cục bộ.');
  };

  if (!hydrated) {
    return <div className="h-72 rounded-xl border border-[#E5E0D5] bg-white animate-pulse" />;
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-[#101828] tracking-tight">
          Cài đặt & Sao lưu dữ liệu
        </h2>
        <p className="text-xs text-[#667085] mt-1">
          Tuỳ chỉnh quy tắc đối chiếu mặc định và quản lý bản sao lưu Excel trên trình duyệt.
        </p>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/90 flex items-center justify-between text-xs text-emerald-900">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" strokeWidth={1.85} />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice(null)} className="font-medium underline cursor-pointer">
            Đóng
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl border border-red-200 bg-red-50/90 flex items-center justify-between text-xs text-red-900">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="font-medium underline cursor-pointer">
            Đóng
          </button>
        </div>
      )}

      {/* Cấu hình quy tắc đối chiếu */}
      <Card>
        <CardHeader
          title="Cấu hình đối chiếu Excel mặc định"
          description="Thiết lập sẵn để mỗi cuối tháng khi mở file Excel kế toán, hệ thống tự chọn đúng cột và tên của bạn."
        />
        <CardContent>
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Tên chủ sở hữu mặc định trên Excel"
                value={ownerNamesText}
                onChange={(e) => setOwnerNamesText(e.target.value)}
                placeholder="Ví dụ: VƯƠNG (cách nhau dấu phẩy nếu nhiều tên)"
                hint="Khớp với giá trị trong cột nhân viên kinh doanh trên sheet Excel."
              />
              <Input
                label="Tên cột chủ sở hữu ưa thích"
                value={preferredOwnerColumn}
                onChange={(e) => setPreferredOwnerColumn(e.target.value)}
                placeholder="Khách hàng của KD"
                hint="Hệ thống tự ưu tiên cột này khi quét dòng tiêu đề Excel."
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="So sánh số tiền mặc định theo"
                value={compareMode}
                onChange={(val) => setCompareMode(val as AmountCompareMode)}
                options={[
                  {
                    value: 'after_vat',
                    label: 'Giá trị sau VAT',
                    description: 'So khớp theo Tổng tiền thanh toán',
                  },
                  {
                    value: 'before_vat',
                    label: 'Tiền hàng (Trước VAT)',
                    description: 'So khớp theo Cộng tiền hàng chưa thuế',
                  },
                ]}
              />
              <Input
                label="Sai số làm tròn cho phép (VNĐ)"
                type="number"
                min={0}
                value={tolerance}
                onChange={(e) => setTolerance(e.target.value)}
                className="font-mono tabular-nums"
                hint="Thường đặt 1đ hoặc 10đ để bỏ qua sai số làm tròn VAT."
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#344054] cursor-pointer">
              <input
                type="checkbox"
                checked={checkAmountMismatch}
                onChange={(e) => setCheckAmountMismatch(e.target.checked)}
                className="rounded border-[#D3CCBE] accent-[#102A43] cursor-pointer"
              />
              Tự động cảnh báo khi số tiền trên Excel lệch so với hoá đơn PDF
            </label>

            <div className="pt-2">
              <Button variant="primary" type="submit">
                <Save className="w-4 h-4" strokeWidth={1.85} />
                Lưu cấu hình
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Sao lưu & Khôi phục bằng Excel */}
      <Card>
        <CardHeader
          title="Sao lưu & Khôi phục dữ liệu (Excel)"
          description="Dữ liệu được lưu trực tiếp trên trình duyệt hiện tại. Nên sao lưu định kỳ ra file Excel (.xlsx) để dễ lưu trữ, xem lại và khôi phục khi dọn bộ nhớ hoặc chuyển máy."
        />
        <CardContent className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#ECE8DF]">
            <div>
              <div className="text-sm font-semibold text-[#101828]">Xuất bản sao lưu toàn bộ</div>
              <div className="text-xs text-[#667085] mt-0.5">
                Bao gồm {invoices.length} hoá đơn, {reconciliationHistory.length} lịch sử đối chiếu
                và toàn bộ cấu hình (gồm 3 sheet: HoaDon, LichSuDoiChieu, CaiDat).
              </div>
            </div>
            <Button
              variant="secondary"
              onClick={() =>
                downloadBackupExcel({
                  invoices,
                  settings,
                  reconciliationHistory,
                })
              }
            >
              <Download className="w-4 h-4" strokeWidth={1.85} />
              Tải file sao lưu (.xlsx)
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#ECE8DF]">
            <div>
              <div className="text-sm font-semibold text-[#101828]">Khôi phục từ file sao lưu Excel</div>
              <div className="flex items-center gap-4 mt-2 text-xs text-[#344054]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="restoreMode"
                    checked={restoreMode === 'merge'}
                    onChange={() => setRestoreMode('merge')}
                    className="accent-[#102A43]"
                  />
                  Gộp thêm vào dữ liệu hiện có
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="restoreMode"
                    checked={restoreMode === 'replace'}
                    onChange={() => setRestoreMode('replace')}
                    className="accent-[#102A43]"
                  />
                  Ghi đè toàn bộ
                </label>
              </div>
            </div>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                className="hidden"
                onChange={handleImportFile}
              />
              <Button variant="secondary" onClick={() => fileInputRef.current?.click()}>
                <Upload className="w-4 h-4" strokeWidth={1.85} />
                Chọn file Excel khôi phục
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-red-200/80 bg-red-50/40">
            <div>
              <div className="text-sm font-semibold text-[#101828]">
                Xóa dữ liệu cục bộ
              </div>
              <div className="text-xs text-[#667085] mt-0.5">
                Xóa sạch toàn bộ hoá đơn, lịch sử đối chiếu và cấu hình trên trình duyệt hiện tại.
              </div>
            </div>
            <Button variant="danger" onClick={handleReset}>
              <Trash2 className="w-4 h-4" strokeWidth={1.85} />
              Xóa toàn bộ dữ liệu
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
