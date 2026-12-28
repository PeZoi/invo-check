'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Moon,
  Save,
  ShieldAlert,
  SlidersHorizontal,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import type { AmountCompareMode } from '@/types/invoice';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { PageHeader } from '@/components/layout/PageHeader';
import { loadLastBackupAt } from '@/lib/storage/adapter';
import { applyTheme, loadTheme, type AppTheme } from '@/lib/storage/theme';
import {
  computeRestorePreview,
  downloadBackupExcel,
  parseBackupExcel,
  type BackupPayload,
} from '@/lib/storage/backup';
import { formatDateTimeDisplay } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

type SettingsSectionId = 'reconcile' | 'backup' | 'restore' | 'danger';

const SETTINGS_NAV: Array<{
  id: SettingsSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'reconcile', label: 'Quy tắc đối chiếu', icon: SlidersHorizontal },
  { id: 'backup', label: 'Sao lưu dữ liệu', icon: Download },
  { id: 'restore', label: 'Khôi phục từ Excel', icon: Upload },
  { id: 'danger', label: 'Xoá dữ liệu', icon: Trash2 },
];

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
  const [activeSection, setActiveSection] = useState<SettingsSectionId>('reconcile');

  const [ownerNamesText, setOwnerNamesText] = useState('');
  const [preferredOwnerColumn, setPreferredOwnerColumn] = useState('');
  const [compareMode, setCompareMode] = useState<AmountCompareMode>('after_vat');
  const [tolerance, setTolerance] = useState('1');
  const [checkAmountMismatch, setCheckAmountMismatch] = useState(true);

  // Sao lưu lần cuối & nhắc khi quá 7 ngày
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const [theme, setTheme] = useState<AppTheme>('light');

  // Khôi phục có xem trước (thêm / trùng / ghi đè)
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [pendingRestore, setPendingRestore] = useState<{
    fileName: string;
    payload: BackupPayload;
  } | null>(null);

  // Modal xoá toàn bộ yêu cầu gõ "XOA"
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLastBackupAt(loadLastBackupAt());
    setTheme(loadTheme());
    const handleBackupUpdated = () => setLastBackupAt(loadLastBackupAt());
    const handleThemeUpdated = () => setTheme(loadTheme());
    window.addEventListener('invocheck:backup-updated', handleBackupUpdated);
    window.addEventListener('invocheck:theme-updated', handleThemeUpdated);
    return () => {
      window.removeEventListener('invocheck:backup-updated', handleBackupUpdated);
      window.removeEventListener('invocheck:theme-updated', handleThemeUpdated);
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    setOwnerNamesText(settings.defaultOwnerNames.join(', '));
    setPreferredOwnerColumn(settings.preferredOwnerColumn);
    setCompareMode(settings.amountCompareMode);
    setTolerance(String(settings.amountTolerance));
    setCheckAmountMismatch(settings.checkAmountMismatch);
  }, [hydrated, settings]);

  const backupStatus = useMemo(() => {
    if (!lastBackupAt) {
      return {
        daysAgo: null as number | null,
        isOverdue: invoices.length > 0,
      };
    }
    const diffMs = Date.now() - new Date(lastBackupAt).getTime();
    const daysAgo = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
    return {
      daysAgo,
      isOverdue: daysAgo >= 7,
    };
  }, [lastBackupAt, invoices.length]);

  const restorePreview = useMemo(() => {
    if (!pendingRestore) return null;
    return computeRestorePreview(invoices, pendingRestore.payload, restoreMode);
  }, [pendingRestore, invoices, restoreMode]);

  const handleTriggerBackup = () => {
    downloadBackupExcel({
      invoices,
      settings,
      reconciliationHistory,
    });
    setNotice('Đã tải xuống bản sao lưu Excel mới nhất.');
  };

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

  const handleSelectRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setNotice(null);

    try {
      const payload = await parseBackupExcel(file);
      setPendingRestore({ fileName: file.name, payload });
      setActiveSection('restore');
    } catch (err) {
      setPendingRestore(null);
      setError(
        err instanceof Error ? err.message : 'File sao lưu Excel không hợp lệ.'
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmRestore = () => {
    if (!pendingRestore || !restorePreview) return;
    importBackup(pendingRestore.payload, restoreMode);
    const historyNote =
      restorePreview.historyCount > 0
        ? ` và ${restorePreview.historyCount} lịch sử đối chiếu`
        : '';
    setNotice(
      restoreMode === 'replace'
        ? `Đã khôi phục (ghi đè toàn bộ) ${restorePreview.incomingCount} hoá đơn${historyNote}.`
        : `Đã gộp thêm ${restorePreview.toAdd} hoá đơn mới (bỏ qua ${restorePreview.duplicates} hoá đơn trùng)${historyNote}.`
    );
    setPendingRestore(null);
  };

  const handleConfirmReset = () => {
    if (resetConfirmText.trim().toUpperCase() !== 'XOA') return;
    resetAllData();
    setLastBackupAt(null);
    setResetModalOpen(false);
    setResetConfirmText('');
    setPendingRestore(null);
    setNotice('Đã xóa toàn bộ dữ liệu cục bộ trên trình duyệt.');
  };

  const scrollToSection = (id: SettingsSectionId) => {
    setActiveSection(id);
    const el = document.getElementById(`settings-${id}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (!hydrated) {
    return (
      <div className="space-y-6">
        <div className="h-14 rounded-[12px] bg-surface-subtle animate-pulse" />
        <div className="h-72 rounded-[12px] border border-line bg-surface animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Tiêu đề duy nhất cùng hàng với nút sao lưu (không sticky đè nội dung) */}
      <PageHeader
        title="Cài đặt & Sao lưu"
        description="Tuỳ chỉnh quy tắc đối chiếu mặc định và quản lý bản sao lưu Excel trên trình duyệt."
        showMonthSelector={false}
        actions={
          <Button variant="primary" size="md" onClick={handleTriggerBackup}>
            <Download className="w-4 h-4" strokeWidth={1.85} />
            Tải bản sao lưu (.xlsx)
          </Button>
        }
      />

      {notice && (
        <div className="p-3.5 rounded-[12px] border border-ledger-border bg-ledger-soft flex items-center justify-between gap-3 text-[13px] text-ledger">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.85} />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="font-medium underline cursor-pointer shrink-0"
          >
            Đóng
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-[12px] border border-stamp-border bg-stamp-soft flex items-center justify-between gap-3 text-[13px] text-stamp">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="font-medium underline cursor-pointer shrink-0"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Bố cục 2 cột: Mục lục bên trái, nội dung bên phải */}
      <div className="grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)] gap-6 items-start">
        {/* Cột trái: Mục lục cài đặt */}
        <nav
          aria-label="Mục lục cài đặt"
          className="lg:sticky lg:top-6 bg-surface border border-line rounded-[12px] p-2 flex flex-wrap lg:flex-col gap-1"
        >
          {SETTINGS_NAV.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className={cn(
                  'flex-1 lg:flex-none flex items-center gap-2.5 px-3 py-2.5 rounded-[8px] text-[13px] font-medium transition-colors cursor-pointer text-left',
                  isActive
                    ? 'bg-ledger-soft text-ledger font-semibold'
                    : item.id === 'danger'
                      ? 'text-stamp hover:bg-stamp-soft/70'
                      : 'text-muted hover:text-ink hover:bg-paper'
                )}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.85} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Cột phải: Nội dung từng khối */}
        <div className="space-y-6 min-w-0">
          {/* 1. Quy tắc đối chiếu */}
          <section id="settings-reconcile" className="scroll-mt-6">
            <Card>
              <CardHeader
                title="Quy tắc đối chiếu Excel mặc định"
                description="Thiết lập sẵn để mỗi cuối tháng mở file kế toán, hệ thống tự chọn đúng cột và tên của bạn."
              />
              <CardContent>
                <form onSubmit={handleSaveSettings} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="Tên KD mặc định trên Excel"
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
                      hint="Hệ thống ưu tiên cột này khi tự động quét dòng tiêu đề."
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

                  <label className="inline-flex items-center gap-2 text-[13px] font-medium text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checkAmountMismatch}
                      onChange={(e) => setCheckAmountMismatch(e.target.checked)}
                      className="w-4 h-4 rounded border-line-strong accent-ledger cursor-pointer"
                    />
                    Tự động cảnh báo khi số tiền trên Excel lệch so với hoá đơn PDF
                  </label>

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-line mt-2">
                    <div className="flex flex-wrap items-center gap-2 text-[13px]">
                      <span className="text-muted font-medium">Giao diện hiển thị:</span>
                      <div className="inline-flex rounded-[8px] border border-line bg-paper p-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setTheme('light');
                            applyTheme('light');
                          }}
                          className={cn(
                            'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-[13px] font-medium cursor-pointer transition-colors',
                            theme === 'light'
                              ? 'bg-surface text-ink shadow-[0_1px_2px_rgb(20_33_28/0.08)]'
                              : 'text-muted hover:text-ink'
                          )}
                        >
                          <Sun className="w-3.5 h-3.5" strokeWidth={1.85} />
                          Sáng (Giấy sổ)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTheme('dark');
                            applyTheme('dark');
                          }}
                          className={cn(
                            'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-[13px] font-medium cursor-pointer transition-colors',
                            theme === 'dark'
                              ? 'bg-surface text-ink shadow-[0_1px_2px_rgb(20_33_28/0.08)]'
                              : 'text-muted hover:text-ink'
                          )}
                        >
                          <Moon className="w-3.5 h-3.5" strokeWidth={1.85} />
                          Tối (Làm khuya)
                        </button>
                      </div>
                    </div>

                    <Button variant="primary" type="submit">
                      <Save className="w-4 h-4" strokeWidth={1.85} />
                      Lưu cấu hình
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </section>

          {/* 2. Sao lưu dữ liệu + Sao lưu lần cuối & nhắc quá 7 ngày */}
          <section id="settings-backup" className="scroll-mt-6">
            <Card>
              <CardHeader
                title="Sao lưu dữ liệu (.xlsx)"
                description="Dữ liệu được lưu cục bộ trên trình duyệt này. Nên xuất file Excel định kỳ để tránh mất dữ liệu khi dọn trình duyệt."
              />
              <CardContent className="space-y-4">
                {/* Trạng thái "Sao lưu lần cuối" & cảnh báo quá 7 ngày */}
                <div
                  className={cn(
                    'p-4 rounded-[10px] border flex flex-wrap items-center justify-between gap-3',
                    backupStatus.isOverdue
                      ? 'border-amber-border bg-amber-soft/75'
                      : 'border-line bg-paper'
                  )}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    {backupStatus.isOverdue ? (
                      <AlertTriangle
                        className="w-4 h-4 text-amber shrink-0 mt-0.5"
                        strokeWidth={2}
                      />
                    ) : (
                      <Clock className="w-4 h-4 text-ledger shrink-0 mt-0.5" strokeWidth={1.9} />
                    )}
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold text-ink">
                        {lastBackupAt ? (
                          <>
                            Sao lưu lần cuối:{' '}
                            <span className="font-mono">
                              {formatDateTimeDisplay(lastBackupAt)}
                            </span>
                          </>
                        ) : (
                          'Chưa sao lưu lần nào trên trình duyệt này'
                        )}
                      </div>
                      <p className="text-[13px] text-muted mt-0.5">
                        {backupStatus.isOverdue
                          ? lastBackupAt
                            ? `Đã qua ${backupStatus.daysAgo} ngày (quá 7 ngày). Bạn nên tải bản sao lưu mới để đảm bảo an toàn.`
                            : `Bạn đang lưu ${invoices.length} hoá đơn chưa được sao lưu ra máy tính.`
                          : backupStatus.daysAgo !== null
                            ? backupStatus.daysAgo === 0
                              ? 'Bản sao lưu được cập nhật hôm nay.'
                              : `Cách đây ${backupStatus.daysAgo} ngày — đang trong chu kỳ an toàn 7 ngày.`
                            : 'Bắt đầu tải hoá đơn rồi sao lưu định kỳ.'}
                      </p>
                    </div>
                  </div>

                  {backupStatus.isOverdue && (
                    <Button variant="primary" size="sm" onClick={handleTriggerBackup}>
                      <Download className="w-3.5 h-3.5" strokeWidth={1.9} />
                      Sao lưu ngay
                    </Button>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                  <div>
                    <div className="text-[14px] font-semibold text-ink">
                      Xuất toàn bộ sổ dữ liệu
                    </div>
                    <div className="text-[13px] text-muted mt-0.5">
                      Gồm <strong className="font-mono text-ink">{invoices.length}</strong> hoá
                      đơn,{' '}
                      <strong className="font-mono text-ink">
                        {reconciliationHistory.length}
                      </strong>{' '}
                      lịch sử đối chiếu và cấu hình (3 sheet: HoaDon, LichSuDoiChieu, CaiDat).
                    </div>
                  </div>
                  <Button variant="secondary" onClick={handleTriggerBackup}>
                    <Download className="w-4 h-4" strokeWidth={1.85} />
                    Tải file sao lưu (.xlsx)
                  </Button>
                </div>
              </CardContent>
            </Card>
          </section>

          {/* 3. Khôi phục từ Excel — xem trước số hoá đơn sẽ thêm, trùng, ghi đè */}
          <section id="settings-restore" className="scroll-mt-6">
            <Card>
              <CardHeader
                title="Khôi phục từ file sao lưu Excel"
                description="Chọn file sao lưu để xem trước số hoá đơn sẽ thêm, trùng hoặc bị ghi đè trước khi áp dụng."
              />
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-4 text-[13px] text-ink">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="restoreMode"
                        checked={restoreMode === 'merge'}
                        onChange={() => setRestoreMode('merge')}
                        className="accent-ledger"
                      />
                      Gộp thêm vào dữ liệu hiện có
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="restoreMode"
                        checked={restoreMode === 'replace'}
                        onChange={() => setRestoreMode('replace')}
                        className="accent-ledger"
                      />
                      Ghi đè toàn bộ
                    </label>
                  </div>

                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                      className="hidden"
                      onChange={handleSelectRestoreFile}
                    />
                    <Button variant="secondary" onClick={() => fileInputRef.current?.click()}>
                      <Upload className="w-4 h-4" strokeWidth={1.85} />
                      Chọn file Excel khôi phục
                    </Button>
                  </div>
                </div>

                {/* Hộp xem trước khôi phục */}
                {pendingRestore && restorePreview && (
                  <div className="rounded-[12px] border border-ledger-border bg-paper p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[14px] font-semibold text-ink min-w-0">
                        <FileSpreadsheet className="w-4 h-4 text-ledger shrink-0" />
                        <span className="truncate">{pendingRestore.fileName}</span>
                      </div>
                      <Badge tone="brand">
                        {restorePreview.incomingCount} hoá đơn trong file
                      </Badge>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="rounded-[10px] border border-ledger-border bg-surface p-3.5">
                        <div className="text-[12px] font-semibold text-ledger">Sẽ thêm mới</div>
                        <div className="app-kpi-num text-ledger mt-1">
                          {restorePreview.toAdd}
                        </div>
                        <div className="text-[12px] text-muted mt-0.5">hoá đơn mới</div>
                      </div>

                      <div className="rounded-[10px] border border-amber-border bg-surface p-3.5">
                        <div className="text-[12px] font-semibold text-amber">Trùng số HĐ</div>
                        <div className="app-kpi-num text-amber mt-1">
                          {restorePreview.duplicates}
                        </div>
                        <div className="text-[12px] text-muted mt-0.5">
                          {restoreMode === 'merge' ? 'sẽ bỏ qua' : 'sẽ thay bằng bản file'}
                        </div>
                      </div>

                      <div className="rounded-[10px] border border-stamp-border bg-surface p-3.5">
                        <div className="text-[12px] font-semibold text-stamp">Bị ghi đè</div>
                        <div className="app-kpi-num text-stamp mt-1">
                          {restorePreview.toOverwrite}
                        </div>
                        <div className="text-[12px] text-muted mt-0.5">
                          {restoreMode === 'merge'
                            ? 'giữ nguyên dữ liệu cũ'
                            : 'HĐ hiện có bị thay thế'}
                        </div>
                      </div>
                    </div>

                    {restorePreview.historyCount > 0 && (
                      <p className="text-[12px] text-muted">
                        File còn kèm{' '}
                        <strong className="font-mono text-ink">
                          {restorePreview.historyCount}
                        </strong>{' '}
                        bản ghi lịch sử đối chiếu.
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setPendingRestore(null)}
                      >
                        Huỷ bỏ
                      </Button>
                      <Button
                        variant={restoreMode === 'replace' ? 'danger' : 'primary'}
                        size="md"
                        onClick={handleConfirmRestore}
                      >
                        {restoreMode === 'replace'
                          ? `Xác nhận ghi đè (${restorePreview.incomingCount} HĐ)`
                          : `Xác nhận thêm ${restorePreview.toAdd} hoá đơn`}
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          {/* 4. Vùng nguy hiểm — Xoá toàn bộ yêu cầu gõ "XOA" */}
          <section id="settings-danger" className="scroll-mt-6">
            <Card className="border-stamp-border">
              <CardHeader
                title="Xoá toàn bộ dữ liệu cục bộ"
                description="Hành động này xoá sạch toàn bộ hoá đơn, ảnh trang PDF, lịch sử đối chiếu và cài đặt trên trình duyệt hiện tại."
              />
              <CardContent>
                <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-[10px] border border-stamp-border bg-stamp-soft/50">
                  <div className="text-[13px] text-ink">
                    Hiện đang có{' '}
                    <strong className="font-mono">{invoices.length}</strong> hoá đơn và{' '}
                    <strong className="font-mono">{reconciliationHistory.length}</strong> lịch sử
                    đối chiếu.
                  </div>
                  <Button
                    variant="danger"
                    onClick={() => {
                      setResetConfirmText('');
                      setResetModalOpen(true);
                    }}
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.85} />
                    Xoá toàn bộ dữ liệu
                  </Button>
                </div>
              </CardContent>
            </Card>
          </section>
        </div>
      </div>

      {/* Modal xác nhận xoá toàn bộ: gợi ý sao lưu trước & yêu cầu gõ "XOA" */}
      <Modal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="Xác nhận xoá toàn bộ dữ liệu"
        subtitle="Không thể hoàn tác sau khi xoá khỏi trình duyệt."
        maxWidthClass="max-w-lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setResetModalOpen(false)}>
              Huỷ bỏ
            </Button>
            <Button
              variant="danger"
              disabled={resetConfirmText.trim().toUpperCase() !== 'XOA'}
              onClick={handleConfirmReset}
            >
              <Trash2 className="w-4 h-4" strokeWidth={1.85} />
              Xoá vĩnh viễn toàn bộ
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="p-3.5 rounded-[10px] border border-stamp-border bg-stamp-soft text-[13px] text-stamp flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2} />
            <div>
              Bạn sắp xoá vĩnh viễn{' '}
              <strong className="font-mono">{invoices.length} hoá đơn</strong>,{' '}
              <strong className="font-mono">{reconciliationHistory.length} lịch sử đối chiếu</strong>{' '}
              và toàn bộ cấu hình đã lưu.
            </div>
          </div>

          {/* Gợi ý tải bản sao lưu trước */}
          <div className="p-3.5 rounded-[10px] border border-line bg-paper flex flex-wrap items-center justify-between gap-3">
            <div className="text-[13px] text-ink">
              <div className="font-semibold">Nên tải bản sao lưu trước khi xoá</div>
              <div className="text-[12px] text-muted mt-0.5">
                Để bạn có thể khôi phục lại bất cứ lúc nào.
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={handleTriggerBackup}>
              <Download className="w-3.5 h-3.5" strokeWidth={1.85} />
              Tải sao lưu (.xlsx)
            </Button>
          </div>

          <Input
            label='Gõ "XOA" (chữ in hoa không dấu) để xác nhận'
            value={resetConfirmText}
            onChange={(e) => setResetConfirmText(e.target.value)}
            placeholder="XOA"
            className="font-mono tracking-widest uppercase"
            autoComplete="off"
          />
        </div>
      </Modal>
    </div>
  );
}
