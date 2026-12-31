'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  Download,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Mail,
  Moon,
  Save,
  ShieldAlert,
  SlidersHorizontal,
  Sun,
  Trash2,
  Upload,
  UserRound,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import type { AmountCompareMode } from '@/types/invoice';
import {
  changeMyPasswordAction,
  deleteAccountAction,
  updateRecoveryEmailAction,
} from '@/lib/data/settings';
import {
  resendRecoveryEmailCodeAction,
  verifyRecoveryEmailCodeAction,
} from '@/lib/auth/actions';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { PageHeader } from '@/components/layout/PageHeader';
import { applyTheme, loadTheme, type AppTheme } from '@/lib/storage/theme';
import {
  computeRestorePreview,
  parseBackupExcel,
  type BackupPayload,
} from '@/lib/storage/backup';
import {
  formatCurrency,
  formatDateDisplay,
  formatDateTimeDisplay,
} from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

type SettingsSectionId =
  | 'account'
  | 'billing'
  | 'reconcile'
  | 'backup'
  | 'restore'
  | 'danger';

const SETTINGS_NAV: Array<{
  id: SettingsSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'account', label: 'Tài khoản & Email', icon: UserRound },
  { id: 'billing', label: 'Gói & Thanh toán', icon: CreditCard },
  { id: 'reconcile', label: 'Quy tắc đối chiếu', icon: SlidersHorizontal },
  { id: 'backup', label: 'Sao lưu dữ liệu', icon: Download },
  { id: 'restore', label: 'Khôi phục từ Excel', icon: Upload },
  { id: 'danger', label: 'Xoá dữ liệu & Tài khoản', icon: Trash2 },
];

const ORDER_STATUS_LABEL: Record<string, { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }> = {
  paid: { label: 'Đã thanh toán', tone: 'success' },
  pending: { label: 'Chờ thanh toán', tone: 'warning' },
  expired: { label: 'Hết hạn', tone: 'neutral' },
  cancelled: { label: 'Đã huỷ', tone: 'neutral' },
  review: { label: 'Cần kiểm tra', tone: 'danger' },
};

export default function SettingsPage() {
  const router = useRouter();
  const {
    hydrated,
    authenticated,
    account,
    plan,
    invoices,
    settings,
    reconciliationHistory,
    paymentOrders,
    updateSettings,
    importBackup,
    resetAllData,
    triggerServerBackupDownload,
    setRecoveryEmailState,
  } = useAppData();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeSection, setActiveSection] = useState<SettingsSectionId>('account');

  // Quy tắc đối chiếu
  const [ownerNamesText, setOwnerNamesText] = useState('');
  const [preferredOwnerColumn, setPreferredOwnerColumn] = useState('');
  const [compareMode, setCompareMode] = useState<AmountCompareMode>('after_vat');
  const [tolerance, setTolerance] = useState('1');
  const [checkAmountMismatch, setCheckAmountMismatch] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);

  // Email khôi phục (thêm/đổi/xoá cần mật khẩu + xác minh 6 số)
  const [newRecoveryEmail, setNewRecoveryEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyingCode, setVerifyingCode] = useState(false);

  // Theme (lưu localStorage UI preference)
  const [theme, setTheme] = useState<AppTheme>('light');

  // Khôi phục từ Excel
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [pendingRestore, setPendingRestore] = useState<{
    fileName: string;
    payload: BackupPayload;
  } | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);

  // Modal xoá toàn bộ dữ liệu nghiệp vụ
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [isResetting, setIsResetting] = useState(false);

  // Modal đổi mật khẩu trực tiếp
  const [changePwModalOpen, setChangePwModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changePwError, setChangePwError] = useState<string | null>(null);
  const [isChangingPw, setIsChangingPw] = useState(false);

  // Modal xoá tài khoản vĩnh viễn
  const [deleteAccModalOpen, setDeleteAccModalOpen] = useState(false);
  const [deleteAccPassword, setDeleteAccPassword] = useState('');
  const [deleteAccConfirmText, setDeleteAccConfirmText] = useState('');
  const [isDeletingAcc, setIsDeletingAcc] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTheme(loadTheme());
    const handleThemeUpdated = () => setTheme(loadTheme());
    window.addEventListener('invocheck:theme-updated', handleThemeUpdated);
    return () => window.removeEventListener('invocheck:theme-updated', handleThemeUpdated);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    setOwnerNamesText(settings.defaultOwnerNames.join(', '));
    setPreferredOwnerColumn(settings.preferredOwnerColumn);
    setCompareMode(settings.amountCompareMode);
    setTolerance(String(settings.amountTolerance));
    setCheckAmountMismatch(settings.checkAmountMismatch);
  }, [hydrated, settings]);

  const lastBackupAt = account?.lastBackupAt ?? null;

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

  const handleTriggerBackup = async () => {
    await triggerServerBackupDownload();
    setNotice('Đã tải xuống bản sao lưu Excel mới nhất từ dữ liệu tài khoản.');
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSavingSettings(true);
    try {
      const parsedOwners = ownerNamesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const parsedTolerance = Math.max(0, Number.parseInt(tolerance, 10) || 0);

      const res = await updateSettings({
        defaultOwnerNames: parsedOwners,
        preferredOwnerColumn: preferredOwnerColumn.trim() || 'Khách hàng của KD',
        amountCompareMode: compareMode,
        amountTolerance: parsedTolerance,
        checkAmountMismatch,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setNotice('Đã lưu cấu hình đối chiếu mặc định lên tài khoản.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleUpdateRecoveryEmail = async (remove = false) => {
    setError(null);
    setNotice(null);
    if (!emailPassword) {
      setError('Vui lòng nhập mật khẩu hiện tại để thay đổi email khôi phục.');
      return;
    }
    setSavingEmail(true);
    try {
      const res = await updateRecoveryEmailAction({
        currentPassword: emailPassword,
        newEmail: remove ? '' : newRecoveryEmail.trim(),
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setRecoveryEmailState(res.data.recoveryEmail);
      setEmailPassword('');
      if (remove) setNewRecoveryEmail('');
      setNotice(res.data.message);
    } finally {
      setSavingEmail(false);
    }
  };

  const handleVerifyEmailCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setVerifyingCode(true);
    try {
      const res = await verifyRecoveryEmailCodeAction({ code: verifyCode });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (account?.recoveryEmail) {
        setRecoveryEmailState({ ...account.recoveryEmail, verified: true });
      }
      setVerifyCode('');
      setNotice(res.message);
    } finally {
      setVerifyingCode(false);
    }
  };

  const handleResendCode = async () => {
    setError(null);
    setNotice(null);
    setVerifyingCode(true);
    try {
      const res = await resendRecoveryEmailCodeAction();
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setNotice(res.message);
    } finally {
      setVerifyingCode(false);
    }
  };

  const openChangePasswordModal = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    setChangePwError(null);
    setChangePwModalOpen(true);
  };

  const handleConfirmChangePassword = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setChangePwError(null);
    if (!currentPassword) {
      setChangePwError('Vui lòng nhập mật khẩu hiện tại.');
      return;
    }
    if (newPassword.length < 8) {
      setChangePwError('Mật khẩu mới cần tối thiểu 8 ký tự.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setChangePwError('Mật khẩu nhập lại chưa khớp.');
      return;
    }
    if (newPassword === currentPassword) {
      setChangePwError('Mật khẩu mới cần khác mật khẩu hiện tại.');
      return;
    }

    setIsChangingPw(true);
    try {
      const res = await changeMyPasswordAction({
        currentPassword,
        newPassword,
        confirmPassword: confirmNewPassword,
      });
      if (!res.ok) {
        setChangePwError(res.error);
        return;
      }
      setChangePwModalOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setError(null);
      setNotice(res.data.message);
    } finally {
      setIsChangingPw(false);
    }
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

  const handleConfirmRestore = async () => {
    if (!pendingRestore || !restorePreview) return;
    setError(null);
    setNotice(null);
    setIsRestoring(true);
    try {
      const res = await importBackup(pendingRestore.payload, restoreMode);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setNotice(
        restoreMode === 'replace'
          ? `Đã khôi phục (ghi đè) và lưu ${res.data.addedCount} hoá đơn lên tài khoản.`
          : `Đã gộp thêm ${res.data.addedCount} hoá đơn mới (bỏ qua ${res.data.skippedDuplicates} hoá đơn trùng).`
      );
      setPendingRestore(null);
    } finally {
      setIsRestoring(false);
    }
  };

  const handleConfirmReset = async () => {
    if (resetConfirmText.trim().toUpperCase() !== 'XOA') return;
    setError(null);
    setIsResetting(true);
    try {
      const res = await resetAllData(resetConfirmText);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setResetModalOpen(false);
      setResetConfirmText('');
      setPendingRestore(null);
      setNotice(
        'Đã xoá toàn bộ hoá đơn và lịch sử đối chiếu trên tài khoản. Lưu ý: bộ đếm hạn mức gói Free không được đặt lại.'
      );
    } finally {
      setIsResetting(false);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    if (deleteAccConfirmText.trim().toUpperCase() !== 'XOA' || !deleteAccPassword) return;
    setError(null);
    setIsDeletingAcc(true);
    try {
      const res = await deleteAccountAction({
        currentPassword: deleteAccPassword,
        confirmText: deleteAccConfirmText,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setDeleteAccModalOpen(false);
      router.push('/');
      router.refresh();
    } finally {
      setIsDeletingAcc(false);
    }
  };

  useEffect(() => {
    const syncFromUrl = () => {
      const hashRaw = window.location.hash.replace(/^#(?:settings-)?/, '');
      const paramRaw = new URLSearchParams(window.location.search).get('tab') || '';
      const candidate = (hashRaw || paramRaw) as SettingsSectionId;
      if (SETTINGS_NAV.some((item) => item.id === candidate)) {
        setActiveSection(candidate);
      }
    };
    const handleTabEvent = (e: Event) => {
      const tab = (e as CustomEvent<string>).detail as SettingsSectionId;
      if (SETTINGS_NAV.some((item) => item.id === tab)) {
        setActiveSection(tab);
        const nextHash = `#settings-${tab}`;
        if (window.location.hash !== nextHash) {
          window.history.replaceState(null, '', nextHash);
        }
      }
    };
    syncFromUrl();
    window.addEventListener('hashchange', syncFromUrl);
    window.addEventListener('popstate', syncFromUrl);
    window.addEventListener('invocheck:settings-tab', handleTabEvent);
    return () => {
      window.removeEventListener('hashchange', syncFromUrl);
      window.removeEventListener('popstate', syncFromUrl);
      window.removeEventListener('invocheck:settings-tab', handleTabEvent);
    };
  }, []);

  const selectTab = (id: SettingsSectionId) => {
    setActiveSection(id);
    if (typeof window !== 'undefined') {
      const nextHash = `#settings-${id}`;
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, '', nextHash);
      }
    }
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
      <PageHeader
        title="Cài đặt & Tài khoản"
        description="Quản lý tài khoản, gói dịch vụ, quy tắc đối chiếu mặc định và sao lưu dữ liệu trên máy chủ."
        showMonthSelector={false}
        actions={
          <Button variant="primary" size="md" onClick={() => void handleTriggerBackup()}>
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

      <div className="grid grid-cols-1 lg:grid-cols-[230px_minmax(0,1fr)] gap-6 items-start">
        <nav
          role="tablist"
          aria-label="Mục lục cài đặt"
          className="lg:sticky lg:top-6 bg-surface border border-line rounded-[12px] p-2 flex flex-wrap lg:flex-col gap-1"
        >
          {SETTINGS_NAV.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                id={`tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`settings-${item.id}`}
                onClick={() => selectTab(item.id)}
                className={cn(
                  'flex-1 lg:flex-none flex items-center gap-2.5 px-3 py-2.5 rounded-[8px] text-[13px] font-medium transition-colors cursor-pointer text-left',
                  isActive
                    ? item.id === 'danger'
                      ? 'bg-stamp-soft text-stamp font-semibold'
                      : 'bg-ledger-soft text-ledger font-semibold'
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

        <div className="min-w-0">
          {/* 1. Tài khoản & Email khôi phục */}
          {activeSection === 'account' && (
          <section
            id="settings-account"
            role="tabpanel"
            aria-labelledby="tab-account"
          >
            <Card>
              <CardHeader
                title="Tài khoản & Email khôi phục"
                description="Dữ liệu đồng bộ tự động giữa các máy tính khi đăng nhập cùng một tài khoản."
              />
              <CardContent className="space-y-5">
                {authenticated && account ? (
                  <>
                    <div className="rounded-[10px] border border-line bg-paper p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-[12px] text-muted">Username đăng nhập</div>
                        <div className="font-mono text-[16px] font-semibold text-ink mt-0.5">
                          {account.username}
                        </div>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={openChangePasswordModal}
                      >
                        <KeyRound className="w-3.5 h-3.5" strokeWidth={1.9} />
                        Đổi mật khẩu
                      </Button>
                    </div>

                    {/* Email khôi phục dạng che */}
                    <div className="rounded-[10px] border border-line bg-surface p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Mail className="w-4 h-4 text-ledger" strokeWidth={1.9} />
                          <span className="text-[14px] font-semibold text-ink">
                            Email khôi phục
                          </span>
                        </div>
                        {account.recoveryEmail ? (
                          <Badge tone={account.recoveryEmail.verified ? 'success' : 'warning'}>
                            {account.recoveryEmail.verified ? 'Đã xác minh' : 'Chưa xác minh'}
                          </Badge>
                        ) : (
                          <Badge tone="neutral">Chưa thiết lập</Badge>
                        )}
                      </div>

                      {account.recoveryEmail && (
                        <div className="text-[13px] text-muted">
                          Email hiện tại:{' '}
                          <strong className="font-mono text-ink">
                            {account.recoveryEmail.masked}
                          </strong>
                        </div>
                      )}

                      {/* Ô nhập mã 6 số nếu chưa xác minh */}
                      {account.recoveryEmail && !account.recoveryEmail.verified && (
                        <form
                          onSubmit={handleVerifyEmailCode}
                          className="p-3 rounded-[8px] border border-amber-border bg-amber-soft/50 space-y-2.5"
                        >
                          <p className="text-[12px] text-ink">
                            Email chưa được xác minh nên chưa dùng để đặt lại mật khẩu được. Nhập
                            mã 6 số đã gửi về hộp thư của bạn:
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              value={verifyCode}
                              onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ''))}
                              placeholder="Mã 6 số"
                              className="h-9 w-36 rounded-[8px] border border-line-strong bg-surface px-3 font-mono text-[14px] tracking-[0.2em] text-ink"
                            />
                            <Button
                              type="submit"
                              variant="primary"
                              size="sm"
                              disabled={verifyingCode || verifyCode.length !== 6}
                            >
                              {verifyingCode ? 'Đang kiểm...' : 'Xác minh'}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={verifyingCode}
                              onClick={() => void handleResendCode()}
                            >
                              Gửi lại mã
                            </Button>
                          </div>
                        </form>
                      )}

                      {/* Form thêm / đổi / gỡ email (cần nhập lại mật khẩu) */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-line">
                        <Input
                          label={account.recoveryEmail ? 'Email khôi phục mới' : 'Thêm email khôi phục'}
                          name="recovery-email-update"
                          type="email"
                          autoComplete="off"
                          value={newRecoveryEmail}
                          onChange={(e) => setNewRecoveryEmail(e.target.value)}
                          placeholder="tenban@gmail.com"
                          hint="Chỉ dùng để lấy lại mật khẩu."
                        />
                        <Input
                          label="Mật khẩu hiện tại (bắt buộc)"
                          name="recovery-email-confirm-password"
                          type="password"
                          autoComplete="new-password"
                          value={emailPassword}
                          onChange={(e) => setEmailPassword(e.target.value)}
                          placeholder="Nhập mật khẩu để xác nhận"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {account.recoveryEmail && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={savingEmail}
                            onClick={() => void handleUpdateRecoveryEmail(true)}
                          >
                            Gỡ email khôi phục
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={savingEmail || !newRecoveryEmail.trim()}
                          onClick={() => void handleUpdateRecoveryEmail(false)}
                        >
                          {savingEmail ? 'Đang lưu...' : 'Lưu & gửi mã xác minh'}
                        </Button>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="p-4 rounded-[10px] border border-line bg-paper flex flex-wrap items-center justify-between gap-3 text-[13px]">
                    <span>Bạn đang ở chế độ xem trước. Đăng nhập để quản lý tài khoản.</span>
                    <Link href="/sign-in">
                      <Button variant="primary" size="sm">
                        Đăng nhập
                      </Button>
                    </Link>
                  </div>
                )}
              </CardContent>
            </Card>
          </section>
          )}

          {/* 2. Gói & Hoá đơn thanh toán */}
          {activeSection === 'billing' && (
          <section
            id="settings-billing"
            role="tabpanel"
            aria-labelledby="tab-billing"
          >
            <Card>
              <CardHeader
                title="Gói dịch vụ & Hoá đơn thanh toán"
                description="Kiểm tra hạn mức gói hiện tại, thời hạn Pro và lịch sử đơn thanh toán."
              />
              <CardContent className="space-y-4">
                <div className="rounded-[10px] border border-line bg-paper p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Crown
                        className={cn(
                          'w-4 h-4',
                          plan.isPro ? 'text-ledger' : 'text-muted'
                        )}
                        strokeWidth={2}
                      />
                      <span className="text-[16px] font-semibold text-ink">
                        {plan.isPro ? 'Gói Pro' : 'Gói Free'}
                      </span>
                      {plan.isPro && <Badge tone="success">Đang hoạt động</Badge>}
                    </div>
                    {plan.isPro ? (
                      <p className="text-[13px] text-muted">
                        Không giới hạn hoá đơn và lượt đối chiếu · Hết hạn ngày{' '}
                        <strong className="font-mono text-ink">
                          {plan.proEndsAt ? formatDateDisplay(plan.proEndsAt.slice(0, 10)) : '—'}
                        </strong>
                      </p>
                    ) : (
                      <p className="text-[13px] text-muted">
                        Đã dùng{' '}
                        <strong className="font-mono text-ink">
                          {plan.invoicesUsed}/{plan.invoicesLimit ?? '∞'}
                        </strong>{' '}
                        hoá đơn ·{' '}
                        <strong className="font-mono text-ink">
                          {plan.reconciliationsUsed}/{plan.reconciliationsLimit ?? '∞'}
                        </strong>{' '}
                        lượt đối chiếu (tính trọn đời).
                      </p>
                    )}
                  </div>
                  <Link href="/pricing">
                    <Button variant="primary" size="md">
                      {plan.isPro ? 'Gia hạn thêm Pro' : 'Xem bảng giá & Nâng cấp'}
                    </Button>
                  </Link>
                </div>

                {/* Danh sách đơn thanh toán */}
                <div className="space-y-2">
                  <div className="text-[13px] font-semibold text-ink">
                    Lịch sử đơn thanh toán
                  </div>
                  {paymentOrders.length === 0 ? (
                    <p className="text-[13px] text-muted">Chưa có đơn thanh toán nào.</p>
                  ) : (
                    <div className="overflow-x-auto rounded-[10px] border border-line">
                      <table className="w-full text-left border-collapse text-[13px]">
                        <thead>
                          <tr className="bg-paper border-b border-line app-col-head">
                            <th className="py-2.5 px-3.5">Mã đơn</th>
                            <th className="py-2.5 px-3.5">Chu kỳ</th>
                            <th className="py-2.5 px-3.5 text-right">Số tiền</th>
                            <th className="py-2.5 px-3.5">Trạng thái</th>
                            <th className="py-2.5 px-3.5 text-right">Ngày tạo</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {paymentOrders.map((order) => {
                            const st = ORDER_STATUS_LABEL[order.status] || {
                              label: order.status,
                              tone: 'neutral' as const,
                            };
                            return (
                              <tr key={order.orderCode}>
                                <td className="py-2.5 px-3.5 font-mono font-medium text-ink">
                                  <Link
                                    href={`/app/checkout/${order.orderCode}`}
                                    className="hover:text-ledger hover:underline"
                                  >
                                    IC{order.orderCode}
                                  </Link>
                                </td>
                                <td className="py-2.5 px-3.5 text-muted">
                                  {order.cycle === 'year' ? 'Pro 1 năm' : 'Pro 1 tháng'}
                                </td>
                                <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-ink">
                                  {formatCurrency(order.amount)}
                                </td>
                                <td className="py-2.5 px-3.5">
                                  <Badge tone={st.tone}>{st.label}</Badge>
                                </td>
                                <td className="py-2.5 px-3.5 text-right font-mono text-[12px] text-muted">
                                  {formatDateTimeDisplay(order.createdAt)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </section>
          )}

          {/* 3. Quy tắc đối chiếu */}
          {activeSection === 'reconcile' && (
          <section
            id="settings-reconcile"
            role="tabpanel"
            aria-labelledby="tab-reconcile"
          >
            <Card>
              <CardHeader
                title="Quy tắc đối chiếu Excel mặc định"
                description="Lưu trên tài khoản để khi đăng nhập ở máy nào hệ thống cũng tự chọn đúng cột và tên của bạn."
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

                    <Button variant="primary" type="submit" disabled={savingSettings}>
                      {savingSettings ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" strokeWidth={1.85} />
                      )}
                      {savingSettings ? 'Đang lưu...' : 'Lưu cấu hình'}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </section>
          )}

          {/* 4. Sao lưu dữ liệu máy chủ */}
          {activeSection === 'backup' && (
          <section
            id="settings-backup"
            role="tabpanel"
            aria-labelledby="tab-backup"
          >
            <Card>
              <CardHeader
                title="Sao lưu dữ liệu (.xlsx)"
                description="Xuất toàn bộ hoá đơn, lịch sử đối chiếu và cấu hình từ tài khoản của bạn ra file Excel để lưu trữ riêng."
              />
              <CardContent className="space-y-4">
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
                          'Chưa tải bản sao lưu Excel nào trên tài khoản này'
                        )}
                      </div>
                      <p className="text-[13px] text-muted mt-0.5">
                        {backupStatus.isOverdue
                          ? lastBackupAt
                            ? `Đã qua ${backupStatus.daysAgo} ngày (quá 7 ngày). Nên tải thêm bản sao lưu Excel để lưu hồ sơ.`
                            : `Bạn đang có ${invoices.length} hoá đơn trên tài khoản.`
                          : backupStatus.daysAgo !== null
                            ? backupStatus.daysAgo === 0
                              ? 'Bản sao lưu đã được tải hôm nay.'
                              : `Cách đây ${backupStatus.daysAgo} ngày.`
                            : 'Bạn có thể tải bản sao lưu bất cứ lúc nào.'}
                      </p>
                    </div>
                  </div>

                  {backupStatus.isOverdue && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => void handleTriggerBackup()}
                    >
                      <Download className="w-3.5 h-3.5" strokeWidth={1.9} />
                      Sao lưu ngay
                    </Button>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                  <div>
                    <div className="text-[14px] font-semibold text-ink">
                      Xuất toàn bộ sổ dữ liệu từ máy chủ
                    </div>
                    <div className="text-[13px] text-muted mt-0.5">
                      Gồm <strong className="font-mono text-ink">{invoices.length}</strong> hoá
                      đơn,{' '}
                      <strong className="font-mono text-ink">
                        {reconciliationHistory.length}
                      </strong>{' '}
                      lịch sử đối chiếu và cấu hình.
                    </div>
                  </div>
                  <Button variant="secondary" onClick={() => void handleTriggerBackup()}>
                    <Download className="w-4 h-4" strokeWidth={1.85} />
                    Tải file sao lưu (.xlsx)
                  </Button>
                </div>
              </CardContent>
            </Card>
          </section>
          )}

          {/* 5. Khôi phục từ Excel */}
          {activeSection === 'restore' && (
          <section
            id="settings-restore"
            role="tabpanel"
            aria-labelledby="tab-restore"
          >
            <Card>
              <CardHeader
                title="Khôi phục từ file sao lưu Excel"
                description="Chọn file sao lưu để xem trước số hoá đơn sẽ thêm, trùng hoặc bị ghi đè. Lưu ý: hoá đơn khôi phục mới tính như lượt tải lên."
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
                      Ghi đè toàn bộ (không reset lượt Free)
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

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={isRestoring}
                        onClick={() => setPendingRestore(null)}
                      >
                        Huỷ bỏ
                      </Button>
                      <Button
                        variant={restoreMode === 'replace' ? 'danger' : 'primary'}
                        size="md"
                        disabled={isRestoring}
                        onClick={() => void handleConfirmRestore()}
                      >
                        {isRestoring
                          ? 'Đang khôi phục...'
                          : restoreMode === 'replace'
                            ? `Xác nhận ghi đè (${restorePreview.incomingCount} HĐ)`
                            : `Xác nhận thêm ${restorePreview.toAdd} hoá đơn`}
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </section>
          )}

          {/* 6. Xoá dữ liệu & Xoá tài khoản */}
          {activeSection === 'danger' && (
          <section
            id="settings-danger"
            role="tabpanel"
            aria-labelledby="tab-danger"
          >
            <Card className="border-stamp-border">
              <CardHeader
                title="Xoá dữ liệu & Xoá tài khoản"
                description="Các hành động dưới đây tác động trực tiếp lên dữ liệu máy chủ và không thể hoàn tác."
              />
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-[10px] border border-line bg-paper">
                  <div className="text-[13px] text-ink space-y-0.5">
                    <div className="font-semibold">Xoá toàn bộ hoá đơn & lịch sử đối chiếu</div>
                    <p className="text-muted">
                      Hiện có <strong className="font-mono text-ink">{invoices.length}</strong> hoá
                      đơn và{' '}
                      <strong className="font-mono text-ink">
                        {reconciliationHistory.length}
                      </strong>{' '}
                      lịch sử đối chiếu. Xoá không làm reset bộ đếm gói Free.
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setResetConfirmText('');
                      setResetModalOpen(true);
                    }}
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.85} />
                    Xoá dữ liệu nghiệp vụ
                  </Button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-[10px] border border-stamp-border bg-stamp-soft/50">
                  <div className="text-[13px] text-ink space-y-0.5 max-w-[52ch]">
                    <div className="font-semibold text-stamp">Xoá tài khoản vĩnh viễn</div>
                    <p className="text-ink/85">
                      Xoá tài khoản và toàn bộ hoá đơn, kết quả đối chiếu, cài đặt và email khôi
                      phục. Lượt dùng thử trên thiết bị và dấu nhận diện hoá đơn đã dùng vẫn được
                      giữ lại để đảm bảo giới hạn miễn phí công bằng.
                    </p>
                  </div>
                  <Button
                    variant="danger"
                    disabled={!authenticated}
                    onClick={() => {
                      setDeleteAccPassword('');
                      setDeleteAccConfirmText('');
                      setDeleteAccModalOpen(true);
                    }}
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.85} />
                    Xoá tài khoản
                  </Button>
                </div>
              </CardContent>
            </Card>
          </section>
          )}
        </div>
      </div>

      {/* Modal xác nhận xoá dữ liệu nghiệp vụ */}
      <Modal
        open={resetModalOpen}
        onClose={() => !isResetting && setResetModalOpen(false)}
        title="Xác nhận xoá dữ liệu nghiệp vụ"
        subtitle="Không thể hoàn tác và không hoàn lượt miễn phí."
        maxWidthClass="max-w-lg"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={isResetting}
              onClick={() => setResetModalOpen(false)}
            >
              Huỷ bỏ
            </Button>
            <Button
              variant="danger"
              disabled={isResetting || resetConfirmText.trim().toUpperCase() !== 'XOA'}
              onClick={() => void handleConfirmReset()}
            >
              <Trash2 className="w-4 h-4" strokeWidth={1.85} />
              {isResetting ? 'Đang xoá...' : 'Xoá toàn bộ dữ liệu'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="p-3.5 rounded-[10px] border border-stamp-border bg-stamp-soft text-[13px] text-stamp flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2} />
            <div>
              Bạn sắp xoá vĩnh viễn{' '}
              <strong className="font-mono">{invoices.length} hoá đơn</strong> và{' '}
              <strong className="font-mono">{reconciliationHistory.length} lịch sử đối chiếu</strong>.
              Bộ đếm lượt đã dùng của gói Free giữ nguyên.
            </div>
          </div>

          <div className="p-3.5 rounded-[10px] border border-line bg-paper flex flex-wrap items-center justify-between gap-3">
            <div className="text-[13px] text-ink">
              <div className="font-semibold">Nên tải bản sao lưu trước khi xoá</div>
              <div className="text-[12px] text-muted mt-0.5">
                Giữ lại một bản Excel trên máy của bạn.
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleTriggerBackup()}
            >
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

      {/* Modal đổi mật khẩu trực tiếp */}
      <Modal
        open={changePwModalOpen}
        onClose={() => !isChangingPw && setChangePwModalOpen(false)}
        title="Đổi mật khẩu"
        subtitle={`Cập nhật mật khẩu mới cho tài khoản ${account?.username || ''}.`}
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={isChangingPw}
              onClick={() => setChangePwModalOpen(false)}
            >
              Huỷ
            </Button>
            <Button
              variant="primary"
              disabled={
                isChangingPw ||
                !currentPassword ||
                newPassword.length < 8 ||
                !confirmNewPassword
              }
              onClick={() => void handleConfirmChangePassword()}
            >
              {isChangingPw ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang lưu...
                </>
              ) : (
                'Lưu mật khẩu mới'
              )}
            </Button>
          </>
        }
      >
        <form onSubmit={handleConfirmChangePassword} className="space-y-4">
          {changePwError && (
            <div className="p-3 rounded-[8px] border border-stamp-border bg-stamp-soft text-[13px] text-stamp flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2} />
              <span>{changePwError}</span>
            </div>
          )}

          <Input
            label="Mật khẩu hiện tại *"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => {
              setCurrentPassword(e.target.value);
              if (changePwError) setChangePwError(null);
            }}
            placeholder="Nhập mật khẩu đang dùng"
          />

          <Input
            label="Mật khẩu mới *"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              if (changePwError) setChangePwError(null);
            }}
            placeholder="Tối thiểu 8 ký tự"
          />

          <Input
            label="Nhập lại mật khẩu mới *"
            type="password"
            autoComplete="new-password"
            value={confirmNewPassword}
            onChange={(e) => {
              setConfirmNewPassword(e.target.value);
              if (changePwError) setChangePwError(null);
            }}
            placeholder="Nhập lại mật khẩu mới"
          />

          <div className="pt-1 text-[12px] text-muted">
            Quên mật khẩu hiện tại?{' '}
            <Link
              href="/reset-password"
              className="font-semibold text-ledger hover:underline"
            >
              Khôi phục bằng email
            </Link>
          </div>
          <button type="submit" className="hidden" aria-hidden="true" />
        </form>
      </Modal>

      {/* Modal xác nhận xoá tài khoản vĩnh viễn */}
      <Modal
        open={deleteAccModalOpen}
        onClose={() => !isDeletingAcc && setDeleteAccModalOpen(false)}
        title="Xoá tài khoản vĩnh viễn"
        subtitle="Toàn bộ hoá đơn và lịch sử đối chiếu sẽ bị xoá ngay lập tức."
        maxWidthClass="max-w-lg"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={isDeletingAcc}
              onClick={() => setDeleteAccModalOpen(false)}
            >
              Huỷ bỏ
            </Button>
            <Button
              variant="danger"
              disabled={
                isDeletingAcc ||
                !deleteAccPassword ||
                deleteAccConfirmText.trim().toUpperCase() !== 'XOA'
              }
              onClick={() => void handleConfirmDeleteAccount()}
            >
              <Trash2 className="w-4 h-4" strokeWidth={1.85} />
              {isDeletingAcc ? 'Đang xoá tài khoản...' : 'Xoá vĩnh viễn tài khoản'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="p-3.5 rounded-[10px] border border-stamp-border bg-stamp-soft text-[13px] text-stamp flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2} />
            <div>
              Tài khoản <strong className="font-mono">{account?.username}</strong> và toàn bộ dữ
              liệu nghiệp vụ sẽ bị xoá vĩnh viễn. Suất thiết bị và mã băm hoá đơn đã dùng vẫn được
              lưu lại (không kèm thông tin cá nhân của bạn).
            </div>
          </div>

          <div className="p-3.5 rounded-[10px] border border-line bg-paper flex flex-wrap items-center justify-between gap-3">
            <span className="text-[13px] font-medium text-ink">
              Tải sao lưu Excel trước khi xoá tài khoản
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleTriggerBackup()}
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.85} />
              Tải sao lưu (.xlsx)
            </Button>
          </div>

          <Input
            label="Mật khẩu hiện tại *"
            type="password"
            value={deleteAccPassword}
            onChange={(e) => setDeleteAccPassword(e.target.value)}
            placeholder="Nhập mật khẩu để xác nhận"
          />

          <Input
            label='Gõ "XOA" (chữ in hoa không dấu) để xác nhận *'
            value={deleteAccConfirmText}
            onChange={(e) => setDeleteAccConfirmText(e.target.value)}
            placeholder="XOA"
            className="font-mono tracking-widest uppercase"
            autoComplete="off"
          />
        </div>
      </Modal>
    </div>
  );
}
