'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Lock,
  ShieldCheck,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import {
  adminAddAdminAction,
  adminRemoveAdminAction,
  adminUpdateSettingsAction,
} from '@/lib/admin/phase2-actions';
import type { AdminMemberRow, AdminSettingEntry } from '@/lib/admin/types';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { UnsavedChangesBar } from './UnsavedChangesBar';
import { ConfirmDiffModal, type DiffChangeRow } from './ConfirmDiffModal';
import { AppliedStamp } from './AppliedStamp';
import { formatDateTimeDisplay } from '@/lib/utils/format';

interface AdminSettingsClientProps {
  initialSettings: AdminSettingEntry[];
  initialAdmins: AdminMemberRow[];
  currentAdminId: string;
}

function getSettingVal<T>(
  list: AdminSettingEntry[],
  key: string,
  fallback: T
): T {
  const found = list.find((s) => s.key === key);
  return found ? (found.value as T) : fallback;
}

export function AdminSettingsClient({
  initialSettings,
  initialAdmins,
  currentAdminId,
}: AdminSettingsClientProps) {
  const router = useRouter();

  const initialMaxPerDevice = Number(
    getSettingVal(initialSettings, 'max_free_accounts_per_device', 3)
  );
  const initialAllowSignups = Boolean(
    getSettingVal(initialSettings, 'allow_signups', true)
  );
  const initialMaint = getSettingVal<{ enabled?: boolean; message?: string }>(
    initialSettings,
    'maintenance_mode',
    { enabled: false, message: '' }
  );
  const initialOrderTtl = Number(
    getSettingVal(initialSettings, 'payment_order_ttl_minutes', 15)
  );
  const initialMaxEmails = Number(
    getSettingVal(initialSettings, 'max_auth_emails_per_hour', 5)
  );
  const initialMaxDiscount = Number(
    getSettingVal(initialSettings, 'max_discount_percent', 50)
  );
  const initialTermsVer = String(
    getSettingVal(initialSettings, 'current_terms_version', '2026-12-29')
  );

  const [maxPerDevice, setMaxPerDevice] = useState(String(initialMaxPerDevice));
  const [allowSignups, setAllowSignups] = useState(initialAllowSignups);
  const [maintEnabled, setMaintEnabled] = useState(Boolean(initialMaint?.enabled));
  const [maintMessage, setMaintMessage] = useState(String(initialMaint?.message ?? ''));
  const [orderTtl, setOrderTtl] = useState(String(initialOrderTtl));
  const [maxEmails, setMaxEmails] = useState(String(initialMaxEmails));
  const [maxDiscount, setMaxDiscount] = useState(String(initialMaxDiscount));
  const [termsVersion, setTermsVersion] = useState(initialTermsVer);

  const [newAdminUsername, setNewAdminUsername] = useState('');

  const [confirmMode, setConfirmMode] = useState<
    | null
    | { kind: 'settings' }
    | { kind: 'add_admin'; username: string }
    | { kind: 'remove_admin'; admin: AdminMemberRow }
  >(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [stampKey, setStampKey] = useState(0);

  const parsedMaxPerDevice = Math.max(0, Math.trunc(Number(maxPerDevice) || 0));
  const parsedOrderTtl = Math.max(5, Math.min(1440, Math.trunc(Number(orderTtl) || 15)));
  const parsedMaxEmails = Math.max(1, Math.min(100, Math.trunc(Number(maxEmails) || 5)));
  const parsedMaxDiscount = Math.max(0, Math.min(100, Math.trunc(Number(maxDiscount) || 0)));

  const settingDiffs = useMemo<DiffChangeRow[]>(() => {
    const diffs: DiffChangeRow[] = [];
    if (parsedMaxPerDevice !== initialMaxPerDevice) {
      diffs.push({
        label: 'Số tài khoản Free mỗi máy',
        before: String(initialMaxPerDevice),
        after: String(parsedMaxPerDevice),
      });
    }
    if (allowSignups !== initialAllowSignups) {
      diffs.push({
        label: 'Cho phép đăng ký mới',
        before: initialAllowSignups ? 'Bật' : 'Tắt',
        after: allowSignups ? 'Bật' : 'Tắt',
      });
    }
    if (
      maintEnabled !== Boolean(initialMaint?.enabled) ||
      maintMessage !== String(initialMaint?.message ?? '')
    ) {
      diffs.push({
        label: 'Chế độ bảo trì',
        before: initialMaint?.enabled ? `Bật (${initialMaint.message || '—'})` : 'Tắt',
        after: maintEnabled ? `Bật (${maintMessage || '—'})` : 'Tắt',
      });
    }
    if (parsedOrderTtl !== initialOrderTtl) {
      diffs.push({
        label: 'Thời hạn đơn thanh toán (phút)',
        before: `${initialOrderTtl} phút`,
        after: `${parsedOrderTtl} phút`,
      });
    }
    if (parsedMaxEmails !== initialMaxEmails) {
      diffs.push({
        label: 'Số mã email mỗi giờ / người',
        before: String(initialMaxEmails),
        after: String(parsedMaxEmails),
      });
    }
    if (parsedMaxDiscount !== initialMaxDiscount) {
      diffs.push({
        label: 'Phần trăm giảm giá tối đa (%)',
        before: `${initialMaxDiscount}%`,
        after: `${parsedMaxDiscount}%`,
      });
    }
    if (termsVersion.trim() !== initialTermsVer) {
      diffs.push({
        label: 'Phiên bản điều khoản hiện hành',
        before: initialTermsVer,
        after: termsVersion.trim(),
      });
    }
    return diffs;
  }, [
    parsedMaxPerDevice,
    initialMaxPerDevice,
    allowSignups,
    initialAllowSignups,
    maintEnabled,
    maintMessage,
    initialMaint,
    parsedOrderTtl,
    initialOrderTtl,
    parsedMaxEmails,
    initialMaxEmails,
    parsedMaxDiscount,
    initialMaxDiscount,
    termsVersion,
    initialTermsVer,
  ]);

  const resetDraft = () => {
    setMaxPerDevice(String(initialMaxPerDevice));
    setAllowSignups(initialAllowSignups);
    setMaintEnabled(Boolean(initialMaint?.enabled));
    setMaintMessage(String(initialMaint?.message ?? ''));
    setOrderTtl(String(initialOrderTtl));
    setMaxEmails(String(initialMaxEmails));
    setMaxDiscount(String(initialMaxDiscount));
    setTermsVersion(initialTermsVer);
  };

  const handleConfirm = async (reason: string) => {
    if (!confirmMode) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      if (confirmMode.kind === 'settings') {
        const res = await adminUpdateSettingsAction({
          entries: {
            max_free_accounts_per_device: parsedMaxPerDevice,
            allow_signups: allowSignups,
            maintenance_mode: {
              enabled: maintEnabled,
              message: maintMessage.trim(),
            },
            payment_order_ttl_minutes: parsedOrderTtl,
            max_auth_emails_per_hour: parsedMaxEmails,
            max_discount_percent: parsedMaxDiscount,
            current_terms_version: termsVersion.trim() || initialTermsVer,
          },
          reason,
        });
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
      } else if (confirmMode.kind === 'add_admin') {
        const res = await adminAddAdminAction({
          username: confirmMode.username,
          reason,
        });
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setNewAdminUsername('');
      } else {
        const res = await adminRemoveAdminAction({
          userId: confirmMode.admin.userId,
          reason,
        });
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
      }

      setConfirmMode(null);
      setStampKey((k) => k + 1);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-20">
      <AppliedStamp stampKey={stampKey} onDone={() => setStampKey(0)} />

      <div>
        <h1 className="app-page-title">Cài đặt hệ thống &amp; Quản trị viên</h1>
        <p className="app-subtext mt-1">
          Điều chỉnh các tham số vận hành động trong <code>app_settings</code> và quản lý
          danh sách quyền quản trị trong bảng <code>admins</code>.
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-[10px] border border-stamp-border bg-stamp-soft px-4 py-3 text-[13px] text-stamp">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Cấu hình app_settings */}
        <Card className="xl:col-span-7">
          <CardHeader
            title="Tham số hệ thống (app_settings)"
            description="Không lưu mật khẩu hay khoá bí mật tại đây — trigger database chặn tự động."
          />
          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[12px] font-semibold text-muted mb-1">
                  Số tài khoản Free tối đa mỗi máy
                </label>
                <input
                  type="number"
                  min={0}
                  value={maxPerDevice}
                  onChange={(e) => setMaxPerDevice(e.target.value)}
                  className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface font-mono text-[13px]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-muted mb-1">
                  Thời hạn đơn thanh toán (phút)
                </label>
                <input
                  type="number"
                  min={5}
                  max={1440}
                  value={orderTtl}
                  onChange={(e) => setOrderTtl(e.target.value)}
                  className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface font-mono text-[13px]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-muted mb-1">
                  Số mã email xác minh tối đa / giờ / tài khoản
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={maxEmails}
                  onChange={(e) => setMaxEmails(e.target.value)}
                  className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface font-mono text-[13px]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-muted mb-1">
                  Phần trăm giảm giá tối đa (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={maxDiscount}
                  onChange={(e) => setMaxDiscount(e.target.value)}
                  className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface font-mono text-[13px]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[12px] font-semibold text-muted mb-1">
                  Phiên bản điều khoản hiện hành (current_terms_version)
                </label>
                <input
                  type="text"
                  value={termsVersion}
                  onChange={(e) => setTermsVersion(e.target.value)}
                  className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface font-mono text-[13px]"
                />
              </div>
            </div>

            {parsedMaxDiscount > 50 && (
              <div className="rounded-[10px] border border-amber-border bg-amber-soft/75 p-3.5 flex items-start gap-2.5 text-[12px] text-ink">
                <AlertTriangle className="w-4 h-4 text-amber shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  <strong>Cảnh báo pháp lý khi nâng trần giảm giá trên 50%:</strong> Nghị định
                  239/2026/NĐ-CP bỏ trần cũ, nhưng Thông tư 39/2025/TT-BCT vẫn có cách hiểu
                  giữ mức 50%. Hãy tham khảo luật sư trước khi áp dụng khuyến mại &gt; 50%.
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-line space-y-3">
              <label className="flex items-center gap-2.5 text-[13px] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowSignups}
                  onChange={(e) => setAllowSignups(e.target.checked)}
                  className="w-4 h-4 accent-ledger"
                />
                Cho phép đăng ký tài khoản mới (allow_signups)
              </label>

              <label className="flex items-center gap-2.5 text-[13px] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={maintEnabled}
                  onChange={(e) => setMaintEnabled(e.target.checked)}
                  className="w-4 h-4 accent-amber"
                />
                Bật chế độ bảo trì (maintenance_mode)
              </label>

              {maintEnabled && (
                <input
                  type="text"
                  value={maintMessage}
                  onChange={(e) => setMaintMessage(e.target.value)}
                  placeholder="Thông báo bảo trì hiển thị cho người dùng..."
                  className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface text-[13px]"
                />
              )}
            </div>

            <div className="rounded-[8px] border border-line bg-paper px-3.5 py-2.5 flex items-center gap-2 text-[12px] text-muted">
              <Lock className="w-3.5 h-3.5 text-ledger shrink-0" />
              <span>
                Khoá payOS, SMTP password và HMAC secret chỉ lưu trong biến môi trường máy chủ
                (.env / Vercel), không lưu trong database.
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Danh sách quản trị viên */}
        <Card className="xl:col-span-5">
          <CardHeader
            title={`Danh sách Quản trị viên (${initialAdmins.length})`}
            description="Lưu trong bảng public.admins. Không thể tự gỡ chính mình hoặc gỡ admin cuối cùng."
          />
          <CardContent className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newAdminUsername.trim()) return;
                setConfirmMode({
                  kind: 'add_admin',
                  username: newAdminUsername.trim().toLowerCase(),
                });
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={newAdminUsername}
                onChange={(e) => setNewAdminUsername(e.target.value)}
                placeholder="Nhập username cần cấp quyền..."
                className="flex-1 h-9 px-3 rounded-[8px] border border-line bg-surface font-mono text-[13px]"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={newAdminUsername.trim().length < 3}
              >
                <UserPlus className="w-3.5 h-3.5" />
                Thêm admin
              </Button>
            </form>

            <ul className="divide-y divide-line rounded-[10px] border border-line overflow-hidden">
              {initialAdmins.map((adm) => {
                const isSelf = adm.userId === currentAdminId;
                return (
                  <li
                    key={adm.userId}
                    className="px-3.5 py-3 flex items-center justify-between gap-2 text-[13px]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-ledger shrink-0" />
                        <span className="font-mono font-semibold text-ink truncate">
                          {adm.username}
                        </span>
                        {isSelf && <Badge tone="brand">Bạn</Badge>}
                      </div>
                      <div className="text-[11px] font-mono text-muted mt-0.5">
                        Thêm lúc {formatDateTimeDisplay(adm.createdAt)}
                      </div>
                    </div>

                    {!isSelf && initialAdmins.length > 1 && (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() =>
                          setConfirmMode({ kind: 'remove_admin', admin: adm })
                        }
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                        Gỡ
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      </div>

      <UnsavedChangesBar
        visible={settingDiffs.length > 0}
        changeCount={settingDiffs.length}
        onDiscard={resetDraft}
        onSave={() => setConfirmMode({ kind: 'settings' })}
        saving={saving}
      />

      <ConfirmDiffModal
        open={Boolean(confirmMode)}
        onClose={() => setConfirmMode(null)}
        title={
          confirmMode?.kind === 'settings'
            ? 'Xác nhận lưu cài đặt hệ thống'
            : confirmMode?.kind === 'add_admin'
              ? `Thêm quản trị viên: ${confirmMode.username}`
              : confirmMode?.kind === 'remove_admin'
                ? `Gỡ quyền quản trị: ${confirmMode.admin.username}`
                : ''
        }
        changes={
          confirmMode?.kind === 'settings'
            ? settingDiffs
            : confirmMode?.kind === 'add_admin'
              ? [
                  {
                    label: `Quyền admin (${confirmMode.username})`,
                    before: 'Người dùng thường',
                    after: 'Quản trị viên (admins)',
                  },
                ]
              : confirmMode?.kind === 'remove_admin'
                ? [
                    {
                      label: `Quyền admin (${confirmMode.admin.username})`,
                      before: 'Quản trị viên (admins)',
                      after: 'Đã gỡ quyền',
                    },
                  ]
                : []
        }
        confirmVariant={confirmMode?.kind === 'remove_admin' ? 'danger' : 'primary'}
        loading={saving}
        onConfirm={handleConfirm}
      />
    </div>
  );
}
