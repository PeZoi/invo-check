'use client';

import React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  CreditCard,
  ShieldAlert,
  Webhook,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AdminOverviewData } from '@/lib/admin/types';
import { AdminKpiCard } from './AdminKpiCard';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import {
  formatCompactCurrency,
  formatCurrency,
  formatDateTimeDisplay,
  formatNumber,
} from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

export function AdminOverviewClient({ data }: { data: AdminOverviewData }) {
  const { kpis, revenue30d, funnel, actionRequired } = data;
  const maxFunnel = Math.max(1, funnel[0]?.count ?? 1);

  const actionItems = [
    {
      label: 'Đơn cần kiểm tra (review)',
      count: actionRequired.reviewOrders,
      href: '/admin/orders?status=review',
      icon: CreditCard,
      urgentTone: 'danger' as const,
      hint: 'Chuyển khoản lệch số tiền hoặc chờ duyệt tay',
    },
    {
      label: 'Ticket đã quá hạn xử lý',
      count: actionRequired.overdueTickets,
      href: '/admin/tickets?sla=overdue',
      icon: Clock,
      urgentTone: 'danger' as const,
      hint: 'Vượt quá mốc SLA đã cam kết',
    },
    {
      label: 'Tài khoản Pro hết hạn trong 7 ngày',
      count: actionRequired.proExpiring7d,
      href: '/admin/users?filter=pro_expiring_7d',
      icon: AlertTriangle,
      urgentTone: 'warning' as const,
      hint: 'Theo dõi gia hạn tự nguyện',
    },
    {
      label: 'Sự cố webhook thanh toán (7 ngày)',
      count: actionRequired.webhookErrors7d,
      href: '/admin/orders?status=review',
      icon: Webhook,
      urgentTone: 'warning' as const,
      hint: 'Sai chữ ký hoặc lệch số tiền từ payOS',
    },
  ];

  const totalPendingActions =
    actionRequired.reviewOrders +
    actionRequired.overdueTickets +
    actionRequired.webhookErrors7d;

  return (
    <div className="space-y-6">
      {/* Header gọn */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="app-page-title">Tổng quan vận hành</h1>
          <p className="app-subtext mt-1">
            Số liệu tổng hợp tại máy chủ theo giờ Việt Nam (UTC+7) · Cập nhật lúc{' '}
            <span className="font-mono text-ink">
              {formatDateTimeDisplay(data.generatedAt)}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge tone={totalPendingActions > 0 ? 'warning' : 'success'} dot>
            {totalPendingActions > 0
              ? `${totalPendingActions} việc cần chú ý`
              : 'Hệ thống ổn định'}
          </Badge>
          <span className="text-[12px] font-mono text-muted">
            Tỉ lệ Free → Pro:{' '}
            <strong className="text-ledger">{kpis.conversionRate}%</strong>
          </span>
        </div>
      </div>

      {/* 4 thẻ KPI chính — bấm vào mở danh sách đã lọc */}
      <section
        aria-label="Chỉ số chính"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <AdminKpiCard
          label="Doanh thu tháng này"
          value={kpis.monthlyRevenue}
          formatter={(v) => formatCurrency(v)}
          subtext="Thực thu trừ hoàn tiền (tháng hiện tại VN)"
          href="/admin/orders?status=paid"
          tone="ledger"
        />
        <AdminKpiCard
          label="Người dùng đang Pro"
          value={kpis.activeProCount}
          formatter={(v) => formatNumber(v)}
          subtext={`Trên tổng ${formatNumber(kpis.totalUsers)} tài khoản (${kpis.conversionRate}% chuyển đổi)`}
          href="/admin/users?plan=pro"
        />
        <AdminKpiCard
          label="Người dùng mới (7 ngày)"
          value={kpis.newUsers7d}
          formatter={(v) => formatNumber(v)}
          subtext="Tài khoản đăng ký trong 7 ngày gần nhất"
          href="/admin/users?filter=new_7d"
        />
        <AdminKpiCard
          label="Ticket sắp / quá hạn"
          value={kpis.ticketsDueSoon}
          formatter={(v) => formatNumber(v)}
          subtext="Hạn SLA còn ≤ 24 giờ hoặc đã quá hạn"
          href="/admin/tickets?sla=due_or_overdue"
          tone={kpis.ticketsDueSoon > 0 ? 'stamp' : 'default'}
        />
      </section>

      {/* Biểu đồ doanh thu 30 ngày + Khối Cần xử lý */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <Card className="xl:col-span-8">
          <CardHeader
            title="Doanh thu 30 ngày gần nhất"
            description="Thực thu theo ngày (giờ Việt Nam, đã trừ khoản hoàn tiền)."
            actions={
              <Link
                href="/admin/orders?status=paid"
                className="text-[12px] font-semibold text-ledger hover:underline inline-flex items-center gap-1"
              >
                <span>Xem đơn hàng</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            }
          />
          <CardContent>
            <div className="w-full h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={revenue30d}
                  margin={{ top: 8, right: 8, left: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#DCD8CC" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#55625B' }}
                    interval={4}
                    axisLine={{ stroke: '#DCD8CC' }}
                    tickLine={false}
                  />
                  <YAxis
                    width={72}
                    tickFormatter={(v: number) => formatCompactCurrency(v)}
                    tick={{ fontSize: 11, fill: '#55625B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#EFECE3' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const item = payload[0].payload as {
                        date: string;
                        revenue: number;
                        orders: number;
                      };
                      return (
                        <div className="rounded-[10px] bg-sidebar-bg text-sidebar-fg border border-white/15 px-3.5 py-2.5 text-[12px] shadow-lg">
                          <div className="font-mono text-lime font-semibold mb-1">
                            {item.date}
                          </div>
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-sidebar-fg/75">Doanh thu</span>
                            <strong className="font-mono tabular-nums">
                              {formatCurrency(item.revenue)}
                            </strong>
                          </div>
                          <div className="flex items-center justify-between gap-4 mt-0.5">
                            <span className="text-sidebar-fg/75">Đơn thanh toán</span>
                            <span className="font-mono tabular-nums">{item.orders}</span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="revenue"
                    fill="#0F5C45"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={18}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Khối Cần xử lý */}
        <Card className="xl:col-span-4">
          <CardHeader
            title="Cần xử lý"
            description="Bấm vào từng mục để mở danh sách đã lọc sẵn."
          />
          <CardContent className="p-0">
            <ul className="divide-y divide-line">
              {actionItems.map((item) => {
                const Icon = item.icon;
                const hasItems = item.count > 0;
                return (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-paper/75 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={cn(
                            'w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0 mt-0.5',
                            hasItems
                              ? item.urgentTone === 'danger'
                                ? 'bg-stamp-soft text-stamp'
                                : 'bg-amber-soft text-amber'
                              : 'bg-surface-subtle text-muted'
                          )}
                        >
                          <Icon className="w-4 h-4" strokeWidth={1.9} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-ink truncate">
                            {item.label}
                          </div>
                          <div className="text-[12px] text-muted truncate">
                            {item.hint}
                          </div>
                        </div>
                      </div>
                      <Badge tone={hasItems ? item.urgentTone : 'neutral'}>
                        <span className="font-mono tabular-nums">{item.count}</span>
                      </Badge>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      </div>

      {/* Phễu chuyển đổi 5 bước */}
      <Card>
        <CardHeader
          title="Phễu chuyển đổi người dùng"
          description="Đăng ký → Tải hoá đơn đầu → Đối chiếu lần đầu → Chạm hạn mức Free → Thanh toán lên Pro."
        />
        <CardContent className="space-y-3">
          {funnel.map((step, index) => {
            const pctOfTotal =
              maxFunnel > 0 ? Math.round((step.count / maxFunnel) * 1000) / 10 : 0;
            const prevCount = index > 0 ? funnel[index - 1].count : step.count;
            const stepRate =
              index > 0 && prevCount > 0
                ? Math.round((step.count / prevCount) * 1000) / 10
                : null;

            return (
              <div key={step.key} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3 text-[13px]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[11px] text-muted w-5 shrink-0">
                      {index + 1}.
                    </span>
                    <span className="font-medium text-ink truncate">{step.label}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono tabular-nums text-[12px] shrink-0 whitespace-nowrap">
                    <strong className="text-ink text-[14px] min-w-[36px] text-right">
                      {formatNumber(step.count)}
                    </strong>
                    <span className="text-muted min-w-[46px] text-right">
                      {pctOfTotal}%
                    </span>
                    <span className="text-ledger min-w-[142px] text-right">
                      {index === 0
                        ? '—'
                        : stepRate !== null
                          ? `(${stepRate}% bước trước)`
                          : '(—)'}
                    </span>
                  </div>
                </div>
                <div className="h-2.5 w-full rounded-full bg-surface-subtle overflow-hidden">
                  <div
                    className={cn(
                      'h-full rounded-full transition-[width] duration-300',
                      index === funnel.length - 1 ? 'bg-ledger' : 'bg-ink/75'
                    )}
                    style={{ width: `${Math.max(step.count > 0 ? 2 : 0, pctOfTotal)}%` }}
                  />
                </div>
              </div>
            );
          })}

          <div className="pt-3 border-t border-line flex items-center gap-2 text-[12px] text-muted">
            <ShieldAlert className="w-4 h-4 text-ledger shrink-0" />
            <span>
              Mọi số liệu chỉ tổng hợp từ bộ đếm và trạng thái gói — khu vực quản trị không
              đọc nội dung hoá đơn hay kết quả đối chiếu của người dùng.
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
