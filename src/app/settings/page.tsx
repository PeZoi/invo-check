'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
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
import { downloadBackupJson, parseBackupJson } from '@/lib/storage/backup';

export default function SettingsPage() {
  const {
    hydrated,
    invoices,
    settings,
    reconciliationHistory,
    updateSettings,
    importBackup,
    loadDemoData,
    resetAllData,
  } = useAppData();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [ownerNamesText, setOwnerNamesText] = useState('');
  const [preferredOwnerColumn, setPreferredOwnerColumn] = useState('');
  const [profileName, setProfileName] = useState('');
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
    setProfileName(settings.profileName);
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
      profileName: profileName.trim() || 'Kinh doanh',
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
      const text = await file.text();
      const payload = parseBackupJson(text);
      importBackup(payload, restoreMode);
      setNotice(
        `Đã khôi phục thành công ${payload.invoices.length} hoá đơn (${
          restoreMode === 'replace' ? 'Ghi đè toàn bộ' : 'Gộp thêm dữ liệu mới'
        }).`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'File sao lưu không hợp lệ.'
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleLoadDemo = () => {
    if (
      invoices.length > 0 &&
      !window.confirm(
        'Nạp dữ liệu mẫu sẽ thay thế danh sách hiện tại trên trình duyệt. Bạn có muốn tiếp tục?'
      )
    ) {
      return;
    }
    loadDemoData();
    setNotice('Đã nạp dữ liệu mẫu (12 hoá đơn từ Tháng 07/2026 đến Tháng 10/2026).');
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
    return <div className="h-72 rounded-lg border border-slate-200 bg-white animate-pulse" />;
  }

  return (
    <div className="space-y-5 max-w-4xl">
      {notice && (
        <div className="p-3.5 rounded-md border border-emerald-200 bg-emerald-50 flex items-center justify-between text-xs text-emerald-800">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice(null)} className="underline cursor-pointer">
            Đóng
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-md border border-red-200 bg-red-50 flex items-center justify-between text-xs text-red-800">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline cursor-pointer">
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Tên hiển thị cá nhân / bộ phận"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                placeholder="Ví dụ: VƯƠNG — Kinh doanh"
              />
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

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={checkAmountMismatch}
                onChange={(e) => setCheckAmountMismatch(e.target.checked)}
                className="rounded border-slate-300 accent-[#0F3D5E] cursor-pointer"
              />
              Tự động cảnh báo khi số tiền trên Excel lệch so với hoá đơn PDF
            </label>

            <div className="pt-2">
              <Button variant="primary" type="submit">
                <Save className="w-4 h-4" strokeWidth={1.75} />
                Lưu cấu hình
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Sao lưu & Khôi phục LocalStorage */}
      <Card>
        <CardHeader
          title="Sao lưu & Khôi phục dữ liệu (LocalStorage)"
          description="Vì dữ liệu được lưu trực tiếp trên trình duyệt hiện tại, hãy sao lưu định kỳ ra file JSON để tránh mất dữ liệu khi dọn bộ nhớ trình duyệt hoặc chuyển máy."
        />
        <CardContent className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <div className="text-sm font-medium text-slate-900">Xuất bản sao lưu toàn bộ</div>
              <div className="text-xs text-slate-500 mt-0.5">
                Bao gồm {invoices.length} hoá đơn, {reconciliationHistory.length} lịch sử đối chiếu
                và toàn bộ cấu hình.
              </div>
            </div>
            <Button
              variant="secondary"
              onClick={() =>
                downloadBackupJson({
                  invoices,
                  settings,
                  reconciliationHistory,
                })
              }
            >
              <Download className="w-4 h-4" strokeWidth={1.75} />
              Tải file sao lưu (.json)
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <div className="text-sm font-medium text-slate-900">Khôi phục từ file sao lưu</div>
              <div className="flex items-center gap-4 mt-2 text-xs text-slate-700">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="restoreMode"
                    checked={restoreMode === 'merge'}
                    onChange={() => setRestoreMode('merge')}
                    className="accent-[#0F3D5E]"
                  />
                  Gộp thêm vào dữ liệu hiện có
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="restoreMode"
                    checked={restoreMode === 'replace'}
                    onChange={() => setRestoreMode('replace')}
                    className="accent-[#0F3D5E]"
                  />
                  Ghi đè toàn bộ
                </label>
              </div>
            </div>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={handleImportFile}
              />
              <Button variant="secondary" onClick={() => fileInputRef.current?.click()}>
                <Upload className="w-4 h-4" strokeWidth={1.75} />
                Chọn file JSON khôi phục
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-slate-900">
                Dữ liệu mẫu & Khởi tạo lại
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                Nạp nhanh dữ liệu mẫu để trải nghiệm Dashboard hoặc xóa sạch toàn bộ dữ liệu cục bộ.
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={handleLoadDemo}>
                <Database className="w-4 h-4" strokeWidth={1.75} />
                Nạp dữ liệu mẫu
              </Button>
              <Button variant="danger" onClick={handleReset}>
                <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                Xóa toàn bộ dữ liệu
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
