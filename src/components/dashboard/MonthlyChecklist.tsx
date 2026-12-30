'use client';

import React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Download,
  FileCheck2,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { ReconciliationSummarySnapshot } from '@/types/reconciliation';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils/cn';
import { formatAccountingMonth } from '@/lib/utils/format';

interface MonthlyChecklistProps {
  monthLabel: string;
  invoiceCount: number;
  latestSnapshot: ReconciliationSummarySnapshot | null;
  hasRecentBackup: boolean;
  onQuickBackup: () => void;
}

interface ChecklistStep {
  id: string;
  label: string;
  detail: string;
  status: 'done' | 'current' | 'warning' | 'pending';
  href?: string;
}

export function MonthlyChecklist({
  monthLabel,
  invoiceCount,
  latestSnapshot,
  hasRecentBackup,
  onQuickBackup,
}: MonthlyChecklistProps) {
  const issueCount = latestSnapshot
    ? latestSnapshot.counts.wrongOwner +
      latestSnapshot.counts.missingInExcel +
      latestSnapshot.counts.amountMismatch +
      latestSnapshot.counts.duplicateInExcel +
      latestSnapshot.counts.extraInExcel
    : 0;

  const step1Done = invoiceCount > 0;
  const step2Done = step1Done && latestSnapshot !== null;
  const step3Done = step2Done && issueCount === 0;
  const step4Done = step3Done && hasRecentBackup;

  const steps: ChecklistStep[] = [
    {
      id: 'upload',
      label: 'Tải hoá đơn',
      detail: step1Done ? `${invoiceCount} HĐ đã lưu` : 'Chưa tải PDF kỳ này',
      status: step1Done ? 'done' : 'current',
      href: '/app/invoices?upload=1',
    },
    {
      id: 'excel',
      label: 'Nạp Excel',
      detail: step2Done
        ? `Sheet ${latestSnapshot!.sheetName}`
        : step1Done
          ? 'Sẵn sàng đối chiếu'
          : 'Chờ tải hoá đơn',
      status: step2Done ? 'done' : step1Done ? 'current' : 'pending',
      href: '/app/reconcile',
    },
    {
      id: 'resolve',
      label: 'Xử lý sai lệch',
      detail: !step2Done
        ? 'Chưa kiểm tra'
        : issueCount === 0
          ? 'Khớp 100%, 0 lỗi'
          : `Còn ${issueCount} sai lệch`,
      status: step3Done
        ? 'done'
        : step2Done && issueCount > 0
          ? 'warning'
          : 'pending',
      href: '/app/reconcile',
    },
    {
      id: 'close',
      label: 'Chốt sổ',
      detail: step4Done
        ? 'Đã đối chiếu & sao lưu'
        : step3Done
          ? 'Sao lưu bản chốt tháng'
          : 'Sau khi xử lý hết lỗi',
      status: step4Done ? 'done' : step3Done ? 'current' : 'pending',
    },
  ];

  const completedCount = steps.filter((s) => s.status === 'done').length;

  return (
    <section
      aria-label="Việc cần làm tháng này"
      className="bg-surface border border-line rounded-[12px] p-5 shadow-[0_1px_2px_rgb(20_33_28/0.04)] space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="app-card-title">
            Việc cần làm — {monthLabel === 'ALL' ? 'Kỳ gần nhất' : formatAccountingMonth(monthLabel)}
          </h2>
          <p className="app-subtext mt-0.5">
            Hoàn thành{' '}
            <strong className="font-mono text-ink">{completedCount}/4</strong> bước chốt doanh số
            cuối tháng với kế toán.
          </p>
        </div>

        {/* Nút gợi ý đúng bước kế tiếp */}
        <div className="shrink-0">
          {!step1Done ? (
            <Link href="/app/invoices?upload=1">
              <Button variant="primary" size="sm">
                <Upload className="w-3.5 h-3.5" strokeWidth={1.9} />
                Tải hoá đơn PDF
              </Button>
            </Link>
          ) : !step2Done ? (
            <Link href="/app/reconcile">
              <Button variant="primary" size="sm">
                <FileCheck2 className="w-3.5 h-3.5" strokeWidth={1.9} />
                Nạp Excel đối chiếu
              </Button>
            </Link>
          ) : !step3Done ? (
            <Link href="/app/reconcile">
              <Button variant="danger" size="sm">
                <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.9} />
                Xử lý {issueCount} sai lệch
              </Button>
            </Link>
          ) : !step4Done ? (
            <Button variant="primary" size="sm" onClick={onQuickBackup}>
              <Download className="w-3.5 h-3.5" strokeWidth={1.9} />
              Sao lưu chốt sổ
            </Button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-ledger-soft text-ledger border border-ledger-border text-[13px] font-semibold">
              <ShieldCheck className="w-4 h-4" strokeWidth={2} />
              Đã chốt sổ an toàn
            </span>
          )}
        </div>
      </div>

      {/* 4 bước nằm ngang trên desktop, lưới 2x2 trên tablet/mobile */}
      <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {steps.map((step, idx) => {
          const content = (
            <div
              className={cn(
                'h-full rounded-[10px] border p-3.5 flex items-start gap-3 transition-colors',
                step.status === 'done'
                  ? 'bg-ledger-soft/55 border-ledger-border'
                  : step.status === 'warning'
                    ? 'bg-stamp-soft/55 border-stamp-border'
                    : step.status === 'current'
                      ? 'bg-paper border-ink/40'
                      : 'bg-paper/60 border-line'
              )}
            >
              <span
                className={cn(
                  'w-7 h-7 rounded-full flex items-center justify-center shrink-0 font-mono text-[12px] font-semibold mt-0.5',
                  step.status === 'done'
                    ? 'bg-ledger-solid text-[#FFFDF8]'
                    : step.status === 'warning'
                      ? 'bg-stamp-solid text-[#FFFDF8]'
                      : step.status === 'current'
                        ? 'bg-sidebar-bg text-sidebar-fg'
                        : 'bg-surface-subtle text-muted border border-line'
                )}
              >
                {step.status === 'done' ? (
                  <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                ) : step.status === 'warning' ? (
                  <AlertTriangle className="w-3.5 h-3.5" strokeWidth={2.2} />
                ) : (
                  idx + 1
                )}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={cn(
                      'text-[14px] font-semibold truncate',
                      step.status === 'done'
                        ? 'text-ledger'
                        : step.status === 'warning'
                          ? 'text-stamp'
                          : 'text-ink'
                    )}
                  >
                    {step.label}
                  </span>
                  {(step.href || step.id === 'close') && step.status !== 'done' && (
                    <ArrowRight className="w-3.5 h-3.5 text-muted shrink-0" strokeWidth={1.8} />
                  )}
                </div>
                <p className="text-[12px] text-muted mt-0.5 truncate">{step.detail}</p>
              </div>
            </div>
          );

          if (step.href) {
            return (
              <li key={step.id}>
                <Link href={step.href} className="block h-full hover:opacity-95">
                  {content}
                </Link>
              </li>
            );
          }

          return (
            <li key={step.id}>
              {step.id === 'close' && step.status === 'current' ? (
                <button
                  type="button"
                  onClick={onQuickBackup}
                  className="block w-full h-full text-left cursor-pointer hover:opacity-95"
                >
                  {content}
                </button>
              ) : (
                content
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
