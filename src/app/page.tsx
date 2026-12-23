'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { Database, FileCheck2, Upload } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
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
import {
  formatAccountingMonth,
  getPreviousMonth,
} from '@/lib/utils/format';

export default function DashboardPage() {
  const {
    hydrated,
    invoices,
    reconciliationHistory,
    selectedMonth,
    setSelectedMonth,
    loadDemoData,
  } = useAppData();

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

  if (!hydrated) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 h-44 rounded-xl bg-[#0F1C2E]/15 animate-pulse" />
          <div className="lg:col-span-3 h-44 rounded-xl border border-[#E5E0D5] bg-white animate-pulse" />
          <div className="lg:col-span-4 h-44 rounded-xl border border-[#E5E0D5] bg-white animate-pulse" />
        </div>
        <div className="h-80 rounded-xl border border-[#E5E0D5] bg-white animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Khối khởi đầu nhanh khi chưa có dữ liệu */}
      {invoices.length === 0 && (
        <div className="bg-white border border-[#E5E0D5] border-l-4 border-l-[#B45309] rounded-xl p-6 shadow-[0_2px_10px_rgba(16,24,40,0.04)] flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="text-base font-bold text-[#101828] tracking-tight">
              Bắt đầu sổ hoá đơn & đối chiếu cuối tháng
            </h2>
            <p className="text-xs text-[#475467] mt-1.5 leading-relaxed">
              Tải lên các file hoá đơn PDF (đơn trang hoặc đa trang) để hệ thống tự bóc tách số liệu,
              theo dõi doanh số qua các tháng và đối chiếu tự động với file Excel của kế toán.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button variant="secondary" size="md" onClick={loadDemoData}>
              <Database className="w-4 h-4" strokeWidth={1.85} />
              Nạp dữ liệu mẫu
            </Button>
            <Link href="/invoices?upload=1">
              <Button variant="accent" size="md">
                <Upload className="w-4 h-4" strokeWidth={1.85} />
                Tải PDF hoá đơn đầu tiên
              </Button>
            </Link>
          </div>
        </div>
      )}

      {/* Thanh tiêu đề kỳ đang xem */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#101828] tracking-tight">
            {selectedMonth === 'ALL'
              ? 'Tổng hợp toàn bộ các tháng'
              : formatAccountingMonth(selectedMonth)}
          </h2>
          <p className="text-xs text-[#667085] mt-0.5">
            {selectedMonth === 'ALL'
              ? `Theo dõi lũy kế ${kpiStats.invoiceCount} hoá đơn trên toàn bộ lịch sử`
              : `Số liệu bóc tách từ ${kpiStats.invoiceCount} hoá đơn PDF trong kỳ`}
          </p>
        </div>

        <Link href="/reconcile">
          <Button variant="accent" size="md">
            <FileCheck2 className="w-4 h-4" strokeWidth={1.85} />
            Đối chiếu Excel tháng này
          </Button>
        </Link>
      </div>

      {/* Hàng 1: Dải chỉ số chính bất đối xứng */}
      <KpiStrip
        totalAfterVat={kpiStats.totalAfterVat}
        prevMonthAfterVat={kpiStats.prevMonthAfterVat}
        totalBeforeVat={kpiStats.totalBeforeVat}
        totalVat={kpiStats.totalVat}
        invoiceCount={kpiStats.invoiceCount}
        uniqueBuyerCount={kpiStats.uniqueBuyerCount}
        latestSnapshot={activeSnapshot}
        isAllMonths={selectedMonth === 'ALL'}
      />

      {/* Hàng 2: Biểu đồ đa tháng (8 cột) + Top khách hàng (4 cột) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8">
          <MonthlyTrendChart
            data={monthlySeries}
            selectedMonth={selectedMonth}
            onSelectMonth={setSelectedMonth}
          />
        </div>
        <div className="xl:col-span-4">
          <TopBuyersPanel
            buyers={topBuyers}
            periodTotal={kpiStats.totalAfterVat}
          />
        </div>
      </div>

      {/* Hàng 3: Bảng tổng hợp các tháng */}
      <MonthlySummaryTable
        rows={summaryRows}
        selectedMonth={selectedMonth}
        onSelectMonth={setSelectedMonth}
      />
    </div>
  );
}
