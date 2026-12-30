'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  AlertTriangle,
  FileCheck,
  Loader2,
  LogIn,
  RefreshCw,
  WifiOff,
  X,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { Button } from '@/components/ui/Button';

export function AppStatusBanners() {
  const pathname = usePathname();
  const {
    account,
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

  return (
    <div className="space-y-3 mb-5 empty:mb-0">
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
          <Link
            href={`/sign-in?next=${encodeURIComponent(pathname || '/app')}`}
          >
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

      {/* 3. Yêu cầu đồng ý phiên bản điều khoản mới (mục 16: vẫn cho xuất/xoá nếu từ chối) */}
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
            {acceptingTerms ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : null}
            Đồng ý phiên bản mới
          </Button>
        </div>
      )}
    </div>
  );
}
