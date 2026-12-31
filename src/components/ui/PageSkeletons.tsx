import React from 'react';
import { cn } from '@/lib/utils/cn';

function Bone({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('rounded-[8px] bg-line/70 animate-pulse', className)}
    />
  );
}

/**
 * Skeleton chuẩn cho các trang bảng quản trị (/admin/users, /orders, /tickets, /promotions, /audit)
 */
export function AdminTableSkeleton({
  rows = 8,
  showBanner = false,
  showActionButton = false,
}: {
  rows?: number;
  showBanner?: boolean;
  showActionButton?: boolean;
}) {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Đang tải dữ liệu">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <Bone className="h-7 w-56" />
          <Bone className="h-4 w-80 max-w-full" />
        </div>
        {showActionButton && <Bone className="h-10 w-36" />}
      </div>

      {showBanner && (
        <div className="rounded-[12px] border border-line bg-surface p-4 space-y-2">
          <Bone className="h-4 w-3/4" />
          <Bone className="h-3.5 w-1/2" />
        </div>
      )}

      <div className="rounded-[12px] border border-line bg-surface overflow-hidden">
        {/* Toolbar */}
        <div className="p-3 border-b border-line flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
            <Bone className="h-9 w-64 max-w-full" />
            <Bone className="h-9 w-36" />
          </div>
          <Bone className="h-9 w-28" />
        </div>

        {/* Table header */}
        <div className="h-10 px-4 bg-paper border-b border-line flex items-center gap-4">
          <Bone className="h-3 w-28" />
          <Bone className="h-3 w-24" />
          <Bone className="h-3 w-20" />
          <Bone className="h-3 w-24 ml-auto" />
        </div>

        {/* 44px ledger rows */}
        <div className="divide-y divide-line">
          {Array.from({ length: rows }).map((_, idx) => (
            <div key={idx} className="h-[44px] px-4 flex items-center gap-4">
              <Bone className="h-3.5 w-32" />
              <Bone className="h-3.5 w-24 hidden sm:block" />
              <Bone className="h-3.5 w-28 hidden md:block" />
              <Bone className="h-5 w-20 rounded-full ml-auto" />
            </div>
          ))}
        </div>

        {/* Footer pagination */}
        <div className="px-4 py-3 border-t border-line bg-paper flex items-center justify-between">
          <Bone className="h-3.5 w-36" />
          <div className="flex items-center gap-2">
            <Bone className="h-8 w-16" />
            <Bone className="h-8 w-16" />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Skeleton cho trang Tổng quan /admin
 */
export function AdminOverviewSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Đang tải tổng quan quản trị">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <Bone className="h-7 w-52" />
          <Bone className="h-4 w-72 max-w-full" />
        </div>
        <Bone className="h-8 w-36" />
      </div>

      {/* 4 KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="rounded-[12px] border border-line bg-surface p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <Bone className="h-3.5 w-28" />
              <Bone className="h-8 w-8 rounded-[8px]" />
            </div>
            <Bone className="h-7 w-32" />
            <Bone className="h-3 w-40" />
          </div>
        ))}
      </div>

      {/* Chart + Action Required */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 rounded-[12px] border border-line bg-surface p-5 space-y-4">
          <div className="space-y-1.5">
            <Bone className="h-5 w-44" />
            <Bone className="h-3.5 w-64" />
          </div>
          <Bone className="h-[240px] w-full rounded-[10px]" />
        </div>
        <div className="rounded-[12px] border border-line bg-surface p-5 space-y-3">
          <Bone className="h-5 w-32" />
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="rounded-[10px] border border-line bg-paper p-3 flex items-center justify-between"
            >
              <div className="space-y-1.5">
                <Bone className="h-3.5 w-32" />
                <Bone className="h-3 w-24" />
              </div>
              <Bone className="h-6 w-10 rounded-full" />
            </div>
          ))}
        </div>
      </div>

      {/* Funnel */}
      <div className="rounded-[12px] border border-line bg-surface p-5 space-y-4">
        <div className="space-y-1.5">
          <Bone className="h-5 w-48" />
          <Bone className="h-3.5 w-72" />
        </div>
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <div className="flex justify-between">
                <Bone className="h-3.5 w-36" />
                <Bone className="h-3.5 w-24" />
              </div>
              <Bone className="h-2.5 w-full rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Skeleton 2 cột cho /admin/plans, /admin/content, /admin/security, /admin/settings
 */
export function AdminSplitCardsSkeleton({
  statCards = 0,
}: {
  statCards?: number;
}) {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Đang tải cấu hình">
      <div className="space-y-2">
        <Bone className="h-7 w-60" />
        <Bone className="h-4 w-96 max-w-full" />
      </div>

      {statCards > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {Array.from({ length: statCards }).map((_, i) => (
            <div
              key={i}
              className="rounded-[12px] border border-line bg-surface p-4 space-y-2"
            >
              <Bone className="h-3 w-28" />
              <Bone className="h-7 w-16" />
              <Bone className="h-3 w-24" />
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {Array.from({ length: 2 }).map((_, i) => (
          <div
            key={i}
            className="rounded-[12px] border border-line bg-surface p-5 space-y-4"
          >
            <div className="space-y-1.5">
              <Bone className="h-5 w-44" />
              <Bone className="h-3.5 w-64" />
            </div>
            <div className="space-y-3 pt-2 border-t border-line">
              <Bone className="h-10 w-full" />
              <Bone className="h-10 w-full" />
              <Bone className="h-10 w-full" />
              <Bone className="h-24 w-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Skeleton toàn khung khi chuyển từ /app sang /admin
 */
export function AdminShellEntrySkeleton() {
  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-paper text-ink">
      <aside className="hidden lg:flex flex-col w-[240px] shrink-0 h-screen bg-sidebar-bg border-r border-white/10 p-4 space-y-5">
        <div className="flex items-center gap-2.5 pb-4 border-b border-white/10">
          <div className="w-8 h-8 rounded-[8px] bg-white/15 animate-pulse" />
          <div className="space-y-1.5 flex-1">
            <div className="h-3.5 w-24 rounded bg-white/15 animate-pulse" />
            <div className="h-2.5 w-28 rounded bg-white/10 animate-pulse" />
          </div>
        </div>
        <div className="space-y-2.5">
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} className="h-8 rounded-[8px] bg-white/10 animate-pulse" />
          ))}
        </div>
      </aside>
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto">
        <AdminOverviewSkeleton />
      </main>
    </div>
  );
}

/**
 * Skeleton cho trang Tổng quan /app
 */
export function AppDashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Đang tải tổng quan">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-line">
        <div className="space-y-2">
          <Bone className="h-7 w-48" />
          <Bone className="h-4 w-72 max-w-full" />
        </div>
        <div className="flex items-center gap-2">
          <Bone className="h-10 w-36" />
          <Bone className="h-10 w-32" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="rounded-[12px] border border-line bg-surface p-4 space-y-3"
          >
            <Bone className="h-3.5 w-28" />
            <Bone className="h-7 w-24" />
            <Bone className="h-3 w-36" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-[12px] border border-line bg-surface p-5 space-y-4">
          <Bone className="h-5 w-44" />
          <Bone className="h-52 w-full" />
        </div>
        <div className="rounded-[12px] border border-line bg-surface p-5 space-y-3">
          <Bone className="h-5 w-40" />
          <Bone className="h-12 w-full" />
          <Bone className="h-12 w-full" />
          <Bone className="h-12 w-full" />
        </div>
      </div>
    </div>
  );
}

/**
 * Skeleton cho trang Quản lý hoá đơn /app/invoices
 */
export function AppInvoicesSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Đang tải danh sách hoá đơn">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-line">
        <div className="space-y-2">
          <Bone className="h-7 w-52" />
          <Bone className="h-4 w-72 max-w-full" />
        </div>
        <div className="flex items-center gap-2">
          <Bone className="h-10 w-36" />
          <Bone className="h-10 w-32" />
        </div>
      </div>

      <div className="rounded-[12px] border border-dashed border-line bg-surface p-6 flex flex-col items-center gap-2.5">
        <Bone className="h-10 w-10 rounded-full" />
        <Bone className="h-4 w-64" />
        <Bone className="h-3.5 w-48" />
      </div>

      <AdminTableSkeleton rows={7} />
    </div>
  );
}

/**
 * Skeleton cho trang Đối chiếu /app/reconcile
 */
export function AppReconcileSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Đang tải màn hình đối chiếu">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-line">
        <div className="space-y-2">
          <Bone className="h-7 w-56" />
          <Bone className="h-4 w-80 max-w-full" />
        </div>
        <Bone className="h-10 w-36" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="rounded-[12px] border border-line bg-surface p-5 space-y-3">
          <Bone className="h-5 w-40" />
          <Bone className="h-28 w-full" />
          <Bone className="h-10 w-full" />
          <Bone className="h-10 w-full" />
        </div>
        <div className="lg:col-span-2 rounded-[12px] border border-line bg-surface p-5 space-y-4">
          <div className="flex gap-2">
            <Bone className="h-8 w-24" />
            <Bone className="h-8 w-24" />
            <Bone className="h-8 w-24" />
          </div>
          <div className="space-y-2.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Bone key={i} className="h-12 w-full" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Skeleton cho trang Cài đặt dạng tab /app/settings
 */
export function AppSettingsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Đang tải cài đặt">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-line">
        <div className="space-y-2">
          <Bone className="h-7 w-52" />
          <Bone className="h-4 w-80 max-w-full" />
        </div>
        <Bone className="h-10 w-44" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[230px_minmax(0,1fr)] gap-6 items-start">
        <div className="rounded-[12px] border border-line bg-surface p-2 space-y-1.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <Bone key={i} className="h-10 w-full" />
          ))}
        </div>
        <div className="rounded-[12px] border border-line bg-surface p-5 space-y-4">
          <div className="space-y-1.5 pb-3 border-b border-line">
            <Bone className="h-5 w-48" />
            <Bone className="h-3.5 w-72" />
          </div>
          <Bone className="h-16 w-full" />
          <Bone className="h-36 w-full" />
        </div>
      </div>
    </div>
  );
}

/**
 * Skeleton cho trang Thanh toán /app/checkout và /app/checkout/[orderCode]
 */
export function AppCheckoutSkeleton() {
  return (
    <div
      className="max-w-2xl mx-auto py-4 space-y-5"
      aria-busy="true"
      aria-label="Đang tải trang thanh toán"
    >
      <div className="space-y-2">
        <Bone className="h-4 w-32" />
        <Bone className="h-7 w-64" />
      </div>
      <div className="rounded-[14px] border border-line bg-surface p-6 space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <Bone className="h-20 w-full" />
          <Bone className="h-20 w-full" />
        </div>
        <Bone className="h-11 w-full" />
        <div className="pt-3 border-t border-line space-y-2.5">
          <div className="flex justify-between">
            <Bone className="h-4 w-28" />
            <Bone className="h-4 w-24" />
          </div>
          <div className="flex justify-between">
            <Bone className="h-5 w-32" />
            <Bone className="h-6 w-28" />
          </div>
        </div>
        <Bone className="h-11 w-full" />
      </div>
    </div>
  );
}

/**
 * Skeleton cho trang công khai Bảng giá /pricing
 */
export function PublicPricingSkeleton() {
  return (
    <div
      className="min-h-screen bg-paper text-ink"
      aria-busy="true"
      aria-label="Đang tải bảng giá"
    >
      <div className="h-16 border-b border-line bg-surface/80" />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-14 pb-20 space-y-12">
        <div className="flex flex-col items-center text-center space-y-3">
          <Bone className="h-4 w-28" />
          <Bone className="h-10 w-80 max-w-full" />
          <Bone className="h-4 w-96 max-w-full" />
          <Bone className="h-11 w-64 rounded-full mt-2" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
          <div className="rounded-[16px] border border-line bg-surface p-7 space-y-4">
            <Bone className="h-4 w-24" />
            <Bone className="h-8 w-36" />
            <div className="space-y-2.5 pt-4 border-t border-line">
              {Array.from({ length: 6 }).map((_, i) => (
                <Bone key={i} className="h-4 w-full" />
              ))}
            </div>
            <Bone className="h-11 w-full mt-4" />
          </div>
          <div className="rounded-[16px] bg-ink p-7 space-y-4">
            <div className="h-4 w-28 rounded bg-white/15 animate-pulse" />
            <div className="h-8 w-36 rounded bg-white/15 animate-pulse" />
            <div className="space-y-2.5 pt-4 border-t border-white/15">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-4 w-full rounded bg-white/12 animate-pulse" />
              ))}
            </div>
            <div className="h-11 w-full rounded-[8px] bg-lime/40 animate-pulse mt-4" />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Skeleton cho các trang tài liệu & hỗ trợ công khai (/terms, /privacy, /security, /support)
 */
export function PublicDocumentSkeleton() {
  return (
    <div
      className="min-h-screen bg-paper text-ink"
      aria-busy="true"
      aria-label="Đang tải nội dung"
    >
      <div className="h-16 border-b border-line bg-surface/80" />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-12 pb-20 space-y-6">
        <div className="space-y-2.5">
          <Bone className="h-4 w-36" />
          <Bone className="h-9 w-72 max-w-full" />
          <Bone className="h-4 w-52" />
        </div>
        <div className="rounded-[12px] border border-line bg-surface p-5 space-y-2.5">
          <Bone className="h-4 w-full" />
          <Bone className="h-4 w-5/6" />
          <Bone className="h-4 w-2/3" />
        </div>
        <div className="space-y-3 pt-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <Bone
              key={i}
              className={cn('h-4', i % 3 === 0 ? 'w-1/2 h-5 mt-4' : 'w-full')}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Skeleton cho trang Auth (/sign-in, /sign-up, /reset-password)
 */
export function PublicAuthSkeleton() {
  return (
    <div
      className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-paper"
      aria-busy="true"
      aria-label="Đang tải trang tài khoản"
    >
      <div className="hidden lg:flex flex-col justify-between bg-ink p-12">
        <div className="h-8 w-36 rounded bg-white/15 animate-pulse" />
        <div className="space-y-3 max-w-md">
          <div className="h-4 w-32 rounded bg-lime/30 animate-pulse" />
          <div className="h-10 w-full rounded bg-white/15 animate-pulse" />
          <div className="h-4 w-4/5 rounded bg-white/10 animate-pulse" />
        </div>
        <div className="h-4 w-48 rounded bg-white/10 animate-pulse" />
      </div>
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-[420px] space-y-5">
          <div className="space-y-2">
            <Bone className="h-7 w-48" />
            <Bone className="h-4 w-64" />
          </div>
          <Bone className="h-11 w-full" />
          <Bone className="h-11 w-full" />
          <Bone className="h-11 w-full" />
        </div>
      </div>
    </div>
  );
}

/**
 * Skeleton tổng quát khi chuyển giữa các khu vực lớn (/ -> /app, v.v.)
 */
export function RootTransitionSkeleton() {
  return (
    <div
      className="min-h-screen bg-paper text-ink"
      aria-busy="true"
      aria-label="Đang chuyển trang"
    >
      <div className="h-1 bg-ledger-soft overflow-hidden">
        <div className="h-full w-1/3 bg-ledger-solid animate-pulse" />
      </div>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-12 space-y-6">
        <div className="space-y-2">
          <Bone className="h-7 w-56" />
          <Bone className="h-4 w-80 max-w-full" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Bone className="h-28 w-full" />
          <Bone className="h-28 w-full" />
          <Bone className="h-28 w-full" />
        </div>
        <Bone className="h-64 w-full" />
      </div>
    </div>
  );
}
