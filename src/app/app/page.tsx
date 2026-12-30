'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { FileCheck2, Upload } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { MonthlyChecklist } from '@/components/dashboard/MonthlyChecklist';
import { KpiStrip } from '@/components/dashboard/KpiStrip';
import {
  MonthlyTrendChart,
  type MonthlyChartDatum,
} from '@/components/dashboard/MonthlyTrendChart';
import { TopBuyersPanel, type TopBuyerItem } from '@/components/dashboard/TopBuyersPanel';
import {
  MonthlySummaryTable,
  type MonthlySummaryRow,
} from '@/components/dashboard/MonthlySummaryTable';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/layout/PageHeader';
import { GuestPreviewOverlay } from '@/components/preview/GuestPreviewOverlay';
import {
  formatAccountingMonth,
  getPreviousMonth,
} from '@/lib/utils/format';

export default function DashboardPage() {
  const {
    hydrated,
    authenticated,
    isRefreshing,
    account,
    invoices,
    reconciliationHistory,
    selectedMonth,
    setSelectedMonth,
    triggerServerBackupDownload,
  } = useAppData();

  const lastBackupAt = account?.lastBackupAt ?? null;

  const hasRecentBackup = useMemo(() => {
    if (!lastBackupAt) return false;
    const diffDays = (Date.now() - new Date(lastBackupAt).getTime()) / (1000 * 60 * 60 * 24);
    return Number.isFinite(diffDays) && diffDays <= 7;
  }, [lastBackupAt]);

  const periodInvoices = useMemo(() => {
    if (selectedMonth === 'ALL') return invoices;
    return invoices.filter((inv) => inv.accountingMonth === selectedMonth);
  }, [invoices, selectedMonth]);

  const prevMonthInvoices = useMemo(() => {
    if (selectedMonth === 'ALL') return null;
    const prev = getPreviousMonth(selectedMonth);
    return invoices.filter((inv) => inv.accountingMonth === prev);
  }, [invoices, selectedMonth]);

  const kpiStats = useMemo(() => {
    let totalAfterVat = 0;
    let totalBeforeVat = 0;
    let totalVat = 0;
    const buyerSet = new Set<string>();

    for (const inv of periodInvoices) {
      totalAfterVat += inv.totalAmount;
      const before = inv.preTaxAmount ?? inv.totalAmount;
      totalBeforeVat += before;
      totalVat += inv.vatAmount ?? Math.max(0, inv.totalAmount - before);
      if (inv.buyerName.trim()) {
        buyerSet.add(inv.buyerName.trim().toUpperCase());
      }
    }

    const prevMonthAfterVat =
      prevMonthInvoices && prevMonthInvoices.length > 0
        ? prevMonthInvoices.reduce((s, i) => s + i.totalAmount, 0)
        : null;

    return {
      totalAfterVat,
      prevMonthAfterVat,
      totalBeforeVat,
      totalVat,
      invoiceCount: periodInvoices.length,
      uniqueBuyerCount: buyerSet.size,
    };
  }, [periodInvoices, prevMonthInvoices]);

  const latestSnapshotByMonth = useMemo(() => {
    const map = new Map<string, (typeof reconciliationHistory)[number]>();
    for (const snap of reconciliationHistory) {
      if (!map.has(snap.accountingMonth)) {
        map.set(snap.accountingMonth, snap);
      }
    }
    return map;
  }, [reconciliationHistory]);

  const activeSnapshot =
    selectedMonth === 'ALL'
      ? reconciliationHistory[0] || null
      : latestSnapshotByMonth.get(selectedMonth) || null;

  const monthlySeries = useMemo<MonthlyChartDatum[]>(() => {
    const map = new Map<string, MonthlyChartDatum>();
    for (const inv of invoices) {
      const entry = map.get(inv.accountingMonth) || {
        month: inv.accountingMonth,
        totalAfterVat: 0,
        totalBeforeVat: 0,
        invoiceCount: 0,
      };
      entry.totalAfterVat += inv.totalAmount;
      entry.totalBeforeVat += inv.preTaxAmount ?? inv.totalAmount;
      entry.invoiceCount += 1;
      map.set(inv.accountingMonth, entry);
    }
    return Array.from(map.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-12);
  }, [invoices]);

  const topBuyers = useMemo<TopBuyerItem[]>(() => {
    const map = new Map<string, TopBuyerItem>();
    for (const inv of periodInvoices) {
      const name = inv.buyerName.trim() || 'Chưa rõ tên đơn vị';
      const existing = map.get(name) || {
        buyerName: name,
        invoiceCount: 0,
        totalAmount: 0,
      };
      existing.invoiceCount += 1;
      existing.totalAmount += inv.totalAmount;
      map.set(name, existing);
    }
    return Array.from(map.values())
      .sort((a, b) => b.totalAmount - a.totalAmount)
      .slice(0, 6);
  }, [periodInvoices]);

  const summaryRows = useMemo<MonthlySummaryRow[]>(() => {
    return [...monthlySeries]
      .reverse()
      .map((item) => ({
        ...item,
        latestSnapshot: latestSnapshotByMonth.get(item.month) || null,
      }));
  }, [monthlySeries, latestSnapshotByMonth]);

  // "Khách hàng nổi bật" chỉ có 1 khách thì gộp vào card số lượng
  const showSeparateTopBuyers = topBuyers.length >= 2;
  const singleTopBuyer = topBuyers.length === 1 ? topBuyers[0] : null;

  if (!hydrated || isRefreshing) {
    return (
      <div className="space-y-6">
        <div className="h-14 rounded-[12px] bg-surface-subtle animate-pulse" />
        <div className="h-32 rounded-[12px] border border-line bg-surface animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 h-44 rounded-[12px] bg-surface-subtle animate-pulse" />
          <div className="lg:col-span-3 h-44 rounded-[12px] border border-line bg-surface animate-pulse" />
          <div className="lg:col-span-4 h-44 rounded-[12px] border border-line bg-surface animate-pulse" />
        </div>
        <div className="h-80 rounded-[12px] border border-line bg-surface animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Tiêu đề duy nhất cùng hàng với chọn kỳ và nút chính */}
      <PageHeader
        title={
          selectedMonth === 'ALL'
            ? 'Tổng quan tất cả các tháng'
            : `Tổng quan ${formatAccountingMonth(selectedMonth)}`
        }
        description={
          selectedMonth === 'ALL'
            ? `Lũy kế ${kpiStats.invoiceCount} hoá đơn trên toàn bộ sổ lưu trữ`
            : `${kpiStats.invoiceCount} hoá đơn trong kỳ`
        }
        actions={
          <>
            <Link href="/app/invoices?upload=1">
              <Button variant="secondary" size="md">
                <Upload className="w-4 h-4" strokeWidth={1.85} />
                Tải PDF
              </Button>
            </Link>
            <Link href="/app/reconcile">
              <Button variant="primary" size="md">
                <FileCheck2 className="w-4 h-4" strokeWidth={1.85} />
                Đối chiếu tháng này
              </Button>
            </Link>
          </>
        }
      />

      {/* Đầu trang: Khối "Việc cần làm tháng này" */}
      <MonthlyChecklist
        monthLabel={selectedMonth}
        invoiceCount={kpiStats.invoiceCount}
        latestSnapshot={activeSnapshot}
        hasRecentBackup={hasRecentBackup}
        onQuickBackup={() => void triggerServerBackupDownload()}
      />

      {/* Hàng 1: Cuộn giấy máy tính tiền + Card số lượng (gộp KH nếu 1 khách) + Trạng thái đối chiếu */}
      <KpiStrip
        totalAfterVat={kpiStats.totalAfterVat}
        prevMonthAfterVat={kpiStats.prevMonthAfterVat}
        totalBeforeVat={kpiStats.totalBeforeVat}
        totalVat={kpiStats.totalVat}
        invoiceCount={kpiStats.invoiceCount}
        uniqueBuyerCount={kpiStats.uniqueBuyerCount}
        singleTopBuyer={singleTopBuyer}
        latestSnapshot={activeSnapshot}
        isAllMonths={selectedMonth === 'ALL'}
      />

      {/* Hàng 2 & 3: Với khách chưa đăng nhập -> phủ Tờ giấy can + kính lúp 180px lên vùng bảng & Dải đối chiếu */}
      {!authenticated ? (
        <GuestPreviewOverlay>
          <MonthlySummaryTable
            rows={summaryRows}
            selectedMonth={selectedMonth}
            onSelectMonth={setSelectedMonth}
          />
        </GuestPreviewOverlay>
      ) : (
        <>
          {/* Hàng 2: Biểu đồ luôn đủ 6 tháng (+ Top khách hàng nếu >= 2 khách) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className={showSeparateTopBuyers ? 'xl:col-span-8' : 'xl:col-span-12'}>
              <MonthlyTrendChart
                data={monthlySeries}
                selectedMonth={selectedMonth}
                onSelectMonth={setSelectedMonth}
              />
            </div>
            {showSeparateTopBuyers && (
              <div className="xl:col-span-4">
                <TopBuyersPanel
                  buyers={topBuyers}
                  periodTotal={kpiStats.totalAfterVat}
                />
              </div>
            )}
          </div>

          {/* Hàng 3: Bảng tổng hợp các tháng */}
          <MonthlySummaryTable
            rows={summaryRows}
            selectedMonth={selectedMonth}
            onSelectMonth={setSelectedMonth}
          />
        </>
      )}
    </div>
  );
}
