'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  AlertTriangle,
  FileCheck,
  Info,
  Loader2,
  Lock,
  LogIn,
  Megaphone,
  RefreshCw,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { Button } from '@/components/ui/Button';
import { formatDateDisplay } from '@/lib/utils/format';

export function AppStatusBanners() {
  const pathname = usePathname();
  const {
    account,
    plan,
    runtimeConfig,
    isRefreshing,
    networkError,
    sessionExpired,
    clearNetworkError,
    refreshData,
    acceptLatestTerms,
  } = useAppData();

  const [acceptingTerms, setAcceptingTerms] = useState(false);

  const handleAcceptTerms = async () => {
    setAcceptingTerms(true);
    try {
      await acceptLatestTerms();
    } finally {
      setAcceptingTerms(false);
    }
  };

  const { topAnnouncement, maintenanceMode, planChangeNotice } = runtimeConfig.settings;

  return (
    <div className="space-y-3 mb-5 empty:mb-0">
      {/* 0a. Thông báo đầu trang từ cấu hình động */}
      {topAnnouncement.enabled && topAnnouncement.text.trim() && (
        <div
          role="status"
          className="rounded-[12px] border border-ledger-border bg-ledger-soft/65 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[13px] text-ink"
        >
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-ledger shrink-0" strokeWidth={2} />
            <span className="font-medium">{topAnnouncement.text}</span>
          </div>
          {topAnnouncement.href.trim() && (
            <Link
              href={topAnnouncement.href}
              className="font-semibold text-ledger underline shrink-0"
            >
              Xem chi tiết
            </Link>
          )}
        </div>
      )}

      {/* 0b. Chế độ bảo trì */}
      {maintenanceMode.enabled && (
        <div
          role="alert"
          className="rounded-[12px] border border-amber-border bg-amber-soft px-4 py-3 flex items-start gap-2.5 text-[13px] text-ink"
        >
          <Wrench className="w-4 h-4 text-amber shrink-0 mt-0.5" strokeWidth={2} />
          <div>
            <strong className="font-semibold text-amber">Hệ thống đang bảo trì:</strong>{' '}
            {maintenanceMode.message ||
              'Một số thao tác ghi tạm thời có thể bị gián đoạn. Dữ liệu của bạn vẫn an toàn.'}
          </div>
        </div>
      )}

      {/* 0c. Tài khoản bị khoá */}
      {account?.lockedAt && !sessionExpired && (
        <div
          role="alert"
          className="rounded-[12px] border border-stamp-border bg-stamp-soft px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[13px] text-stamp"
        >
          <div className="flex items-start gap-2.5">
            <Lock className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2} />
            <span>
              <strong>Tài khoản đang tạm khoá thao tác ghi.</strong>{' '}
              {account.lockReason && account.lockReason !== '—'
                ? `Lý do: ${account.lockReason}. `
                : ''}
              Bạn vẫn có thể xem, xuất sao lưu Excel hoặc gửi khiếu nại.
            </span>
          </div>
          <Link href="/app/support?category=complaint">
            <Button variant="secondary" size="sm">
              Gửi yêu cầu hỗ trợ
            </Button>
          </Link>
        </div>
      )}

      {/* 0d. Thông báo trước thay đổi chính sách gói (đặc biệt với người đang dùng Pro) */}
      {planChangeNotice.enabled && planChangeNotice.title.trim() && (
        <div
          role="region"
          aria-label="Thông báo thay đổi gói dịch vụ"
          className="rounded-[12px] border border-blue-border bg-blue-soft/75 px-4 py-3 flex items-start gap-2.5 text-[13px] text-ink"
        >
          <Info className="w-4 h-4 text-blue shrink-0 mt-0.5" strokeWidth={2} />
          <div className="space-y-0.5">
            <div className="font-semibold text-blue">
              {planChangeNotice.title}
              {planChangeNotice.effectiveAt
                ? ` (áp dụng từ ${formatDateDisplay(planChangeNotice.effectiveAt.slice(0, 10))})`
                : ''}
            </div>
            <p className="text-ink/90 leading-relaxed">
              {planChangeNotice.body}
              {plan.isPro
                ? ' Quyền lợi gói Pro bạn đã thanh toán vẫn được giữ nguyên đến hết kỳ hiện tại.'
                : ''}
            </p>
          </div>
        </div>
      )}

      {/* 1. Phiên hết hạn */}
      {sessionExpired && (
        <div
          role="alert"
          className="rounded-[12px] border border-stamp-border bg-stamp-soft px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[13px] text-stamp"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={2} />
            <span className="font-medium">
              Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục thao tác.
            </span>
          </div>
          <Link href={`/sign-in?next=${encodeURIComponent(pathname || '/app')}`}>
            <Button variant="danger" size="sm">
              <LogIn className="w-3.5 h-3.5" strokeWidth={1.9} />
              Đăng nhập lại
            </Button>
          </Link>
        </div>
      )}

      {/* 2. Lỗi mạng kèm Thử lại */}
      {networkError && !sessionExpired && (
        <div
          role="alert"
          className="rounded-[12px] border border-amber-border bg-amber-soft px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[13px] text-amber"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <WifiOff className="w-4 h-4 shrink-0" strokeWidth={2} />
            <span className="text-ink font-medium">{networkError}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              disabled={isRefreshing}
              onClick={() => void refreshData()}
            >
              {isRefreshing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.9} />
              )}
              Thử lại
            </Button>
            <button
              type="button"
              onClick={clearNetworkError}
              aria-label="Đóng thông báo lỗi"
              className="p-1.5 rounded-[6px] text-amber hover:bg-amber/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 3. Yêu cầu đồng ý phiên bản điều khoản mới */}
      {account?.needsTermsReconsent && !sessionExpired && (
        <div
          role="region"
          aria-label="Cập nhật điều khoản sử dụng"
          className="rounded-[12px] border border-ledger-border bg-ledger-soft/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[13px]"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <FileCheck className="w-4 h-4 text-ledger shrink-0 mt-0.5" strokeWidth={2} />
            <div className="text-ink leading-relaxed">
              <strong className="font-semibold">
                Điều khoản sử dụng và Chính sách dữ liệu đã có phiên bản mới.
              </strong>{' '}
              Xem chi tiết tại{' '}
              <a
                href="/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-ledger underline"
              >
                Điều khoản
              </a>{' '}
              và{' '}
              <a
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-ledger underline"
              >
                Chính sách dữ liệu
              </a>
              . Nếu không đồng ý, bạn vẫn có thể xuất hoặc xoá dữ liệu của mình trong{' '}
              <Link href="/app/settings" className="font-semibold underline">
                Cài đặt
              </Link>
              .
            </div>
          </div>
          <Button
            variant="primary"
            size="sm"
            disabled={acceptingTerms}
            onClick={() => void handleAcceptTerms()}
          >
            {acceptingTerms ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            Đồng ý phiên bản mới
          </Button>
        </div>
      )}
    </div>
  );
}
