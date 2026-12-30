'use client';

import React, { useMemo, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import {
  CheckCircle2,
  RotateCcw,
  Webhook,
  XCircle,
} from 'lucide-react';
import { adminResolveOrderAction } from '@/lib/admin/actions';
import { confirmPayOsWebhookAction } from '@/lib/billing/actions';
import { exportRowsToCsv } from '@/lib/admin/csv';
import type { AdminOrderRow, PaginatedResult } from '@/lib/admin/types';
import { AdminDataTable } from './AdminDataTable';
import { ConfirmDiffModal, type DiffChangeRow } from './ConfirmDiffModal';
import { AppliedStamp } from './AppliedStamp';
import { Drawer } from '@/components/ui/Drawer';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { formatCurrency, formatDateTimeDisplay } from '@/lib/utils/format';

interface AdminOrdersClientProps {
  initialData: PaginatedResult<AdminOrderRow>;
  initialQuery: {
    search: string;
    status: string;
    cycle: string;
    page: number;
  };
}

const ORDER_STATUS_META: Record<
  AdminOrderRow['status'],
  { label: string; tone: BadgeTone }
> = {
  pending: { label: 'Chờ thanh toán', tone: 'warning' },
  paid: { label: 'Đã thanh toán', tone: 'success' },
  cancelled: { label: 'Đã huỷ', tone: 'neutral' },
  expired: { label: 'Hết hạn', tone: 'neutral' },
  review: { label: 'Cần kiểm tra', tone: 'danger' },
};

type PendingOrderAction =
  | { type: 'activate'; order: AdminOrderRow }
  | { type: 'cancel'; order: AdminOrderRow }
  | { type: 'mark_refund'; order: AdminOrderRow; refundAmount: number };

export function AdminOrdersClient({
  initialData,
  initialQuery,
}: AdminOrdersClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isNavigating, startNavTransition] = useTransition();

  const [selectedOrderCode, setSelectedOrderCode] = useState<number | null>(null);
  const [refundInput, setRefundInput] = useState('');
  const [pendingAction, setPendingAction] = useState<PendingOrderAction | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [webhookBusy, setWebhookBusy] = useState(false);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [stampKey, setStampKey] = useState(0);

  const selectedOrder = useMemo(
    () =>
      initialData.items.find((o) => o.orderCode === selectedOrderCode) ?? null,
    [initialData.items, selectedOrderCode]
  );

  const updateUrlParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (!v || v === 'all' || (k === 'page' && v === '1')) {
        next.delete(k);
      } else {
        next.set(k, v);
      }
    }
    const qs = next.toString();
    startNavTransition(() => {
      router.push(qs ? `${pathname}?${qs}` : pathname);
    });
  };

  const columns = useMemo<ColumnDef<AdminOrderRow, unknown>[]>(
    () => [
      {
        accessorKey: 'orderCode',
        header: 'Mã đơn',
        cell: ({ row }) => (
          <span className="font-mono font-semibold text-ink">
            IC{row.original.orderCode}
          </span>
        ),
      },
      {
        accessorKey: 'username',
        header: 'Username',
        cell: ({ row }) => (
          <span className="font-mono text-ink">
            {row.original.username || '—'}
          </span>
        ),
      },
      {
        accessorKey: 'cycle',
        header: 'Chu kỳ',
        cell: ({ row }) => (
          <span>{row.original.cycle === 'year' ? 'Pro Năm' : 'Pro Tháng'}</span>
        ),
      },
      {
        accessorKey: 'listAmount',
        header: 'Giá gốc',
        cell: ({ row }) => (
          <span className="font-mono tabular-nums text-muted">
            {formatCurrency(row.original.listAmount)}
          </span>
        ),
      },
      {
        accessorKey: 'discountAmount',
        header: 'Giảm giá',
        cell: ({ row }) =>
          row.original.discountAmount > 0 ? (
            <span className="font-mono tabular-nums text-ledger">
              -{formatCurrency(row.original.discountAmount)}
            </span>
          ) : (
            <span className="font-mono text-muted">0đ</span>
          ),
      },
      {
        accessorKey: 'amount',
        header: 'Thực thu',
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <span className="font-mono font-semibold tabular-nums text-ink">
              {formatCurrency(row.original.amount)}
            </span>
            {row.original.refundedAmount > 0 && (
              <Badge tone="warning">
                Hoàn {formatCurrency(row.original.refundedAmount)}
              </Badge>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Trạng thái',
        cell: ({ row }) => {
          const meta = ORDER_STATUS_META[row.original.status];
          return <Badge tone={meta.tone}>{meta.label}</Badge>;
        },
      },
      {
        accessorKey: 'createdAt',
        header: 'Tạo lúc',
        cell: ({ row }) => (
          <span className="font-mono text-[12px] text-muted">
            {formatDateTimeDisplay(row.original.createdAt)}
          </span>
        ),
      },
    ],
    []
  );

  const handleExportCsv = () => {
    exportRowsToCsv({
      filename: `invocheck-orders-page-${initialData.page}.csv`,
      columns: [
        { header: 'Mã đơn', value: (r) => `IC${r.orderCode}` },
        { header: 'Username', value: (r) => r.username ?? '' },
        { header: 'Chu kỳ', value: (r) => r.cycle },
        { header: 'Giá gốc', value: (r) => r.listAmount },
        { header: 'Giảm giá', value: (r) => r.discountAmount },
        { header: 'Thực thu', value: (r) => r.amount },
        { header: 'Đã hoàn tiền', value: (r) => r.refundedAmount },
        { header: 'Mã KM', value: (r) => r.promoCode ?? r.promoName ?? '' },
        { header: 'Trạng thái', value: (r) => r.status },
        { header: 'Tạo lúc', value: (r) => r.createdAt },
        { header: 'Thanh toán lúc', value: (r) => r.paidAt ?? '' },
      ],
      rows: initialData.items,
    });
  };

  const handleConfirmWebhook = async () => {
    setWebhookBusy(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await confirmPayOsWebhookAction();
      if (!res.ok) {
        setErrorMsg(res.error || 'Không thể đăng ký webhook payOS.');
        return;
      }
      setNoticeMsg(`Đã xác nhận webhook payOS thành công: ${res.webhookUrl}`);
    } finally {
      setWebhookBusy(false);
    }
  };

  const modalConfig = useMemo<{
    title: string;
    changes: DiffChangeRow[];
    confirmLabel: string;
    variant: 'primary' | 'danger';
  } | null>(() => {
    if (!pendingAction) return null;
    const o = pendingAction.order;
    if (pendingAction.type === 'activate') {
      return {
        title: `Kích hoạt tay đơn IC${o.orderCode}`,
        changes: [
          { label: 'Trạng thái đơn', before: o.status, after: 'paid (kích hoạt Pro)' },
          {
            label: 'Tài khoản nhận gói',
            before: o.username || '—',
            after: o.cycle === 'year' ? '+1 năm Pro' : '+1 tháng Pro',
          },
        ],
        confirmLabel: 'Xác nhận kích hoạt Pro',
        variant: 'primary',
      };
    }
    if (pendingAction.type === 'cancel') {
      return {
        title: `Huỷ đơn IC${o.orderCode}`,
        changes: [
          { label: 'Trạng thái đơn', before: o.status, after: 'cancelled' },
        ],
        confirmLabel: 'Xác nhận huỷ đơn',
        variant: 'danger',
      };
    }
    return {
      title: `Ghi nhận hoàn tiền đơn IC${o.orderCode}`,
      changes: [
        {
          label: 'Số tiền hoàn',
          before: formatCurrency(o.refundedAmount),
          after: formatCurrency(pendingAction.refundAmount),
        },
      ],
      confirmLabel: 'Ghi nhận hoàn tiền',
      variant: 'danger',
    };
  }, [pendingAction]);

  const executeOrderAction = async (reason: string) => {
    if (!pendingAction) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await adminResolveOrderAction({
        orderCode: pendingAction.order.orderCode,
        action: pendingAction.type,
        refundAmount:
          pendingAction.type === 'mark_refund' ? pendingAction.refundAmount : null,
        reason,
      });
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      setPendingAction(null);
      setStampKey((k) => k + 1);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <AppliedStamp stampKey={stampKey} onDone={() => setStampKey(0)} />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="app-page-title">Đơn hàng thanh toán</h1>
          <p className="app-subtext mt-1">
            Theo dõi giá gốc, khuyến mại, thực thu, sự kiện webhook payOS và xử lý đơn review
            hoặc hoàn tiền.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          disabled={webhookBusy}
          onClick={() => void handleConfirmWebhook()}
        >
          <Webhook className="w-3.5 h-3.5" />
          {webhookBusy ? 'Đang xác nhận...' : 'Đăng ký Webhook payOS'}
        </Button>
      </div>

      {noticeMsg && (
        <div className="rounded-[10px] border border-ledger-border bg-ledger-soft px-4 py-3 text-[13px] text-ledger">
          {noticeMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-[10px] border border-stamp-border bg-stamp-soft px-4 py-3 text-[13px] text-stamp">
          {errorMsg}
        </div>
      )}

      <AdminDataTable
        columns={columns}
        data={initialData.items}
        total={initialData.total}
        page={initialData.page}
        pageSize={initialData.pageSize}
        searchValue={initialQuery.search}
        searchPlaceholder="Tìm mã đơn (IC...), username, mã KM..."
        isLoading={isNavigating}
        getRowId={(r) => String(r.orderCode)}
        selectedRowId={selectedOrderCode ? String(selectedOrderCode) : null}
        onRowClick={(r) => {
          setSelectedOrderCode(r.orderCode);
          setRefundInput(String(r.amount));
        }}
        onSearchChange={(q) => updateUrlParams({ q, page: '1' })}
        onPageChange={(nextPage) => updateUrlParams({ page: String(nextPage) })}
        onExportCsv={handleExportCsv}
        filters={
          <>
            <Select
              size="sm"
              value={initialQuery.status}
              onChange={(val) => updateUrlParams({ status: val, page: '1' })}
              ariaLabel="Lọc theo trạng thái đơn"
              className="w-auto min-w-[155px]"
              options={[
                { value: 'all', label: 'Mọi trạng thái' },
                { value: 'review', label: 'Cần kiểm tra' },
                { value: 'paid', label: 'Đã thanh toán' },
                { value: 'pending', label: 'Chờ thanh toán' },
                { value: 'expired', label: 'Hết hạn' },
                { value: 'cancelled', label: 'Đã huỷ' },
              ]}
            />
            <Select
              size="sm"
              value={initialQuery.cycle}
              onChange={(val) => updateUrlParams({ cycle: val, page: '1' })}
              ariaLabel="Lọc theo chu kỳ"
              className="w-auto min-w-[130px]"
              options={[
                { value: 'all', label: 'Mọi chu kỳ' },
                { value: 'month', label: 'Pro Tháng' },
                { value: 'year', label: 'Pro Năm' },
              ]}
            />
          </>
        }
      />

      {/* Ngăn chi tiết đơn hàng 560px / 280ms */}
      <Drawer
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrderCode(null)}
        title={selectedOrder ? `Đơn hàng IC${selectedOrder.orderCode}` : ''}
        subtitle={
          selectedOrder
            ? `${selectedOrder.username || 'Không rõ tài khoản'} · ${
                selectedOrder.cycle === 'year' ? 'Pro Năm' : 'Pro Tháng'
              }`
            : undefined
        }
      >
        {selectedOrder && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2">
              <Badge tone={ORDER_STATUS_META[selectedOrder.status].tone}>
                {ORDER_STATUS_META[selectedOrder.status].label}
              </Badge>
              <span className="font-mono text-[12px] text-muted">
                Tạo lúc {formatDateTimeDisplay(selectedOrder.createdAt)}
              </span>
            </div>

            <div className="rounded-[10px] border border-line bg-paper p-4 space-y-2 text-[13px]">
              <div className="flex justify-between">
                <span className="text-muted">Giá gốc</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(selectedOrder.listAmount)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">
                  Giảm giá
                  {selectedOrder.promoCode
                    ? ` (${selectedOrder.promoCode})`
                    : selectedOrder.promoName
                      ? ` (${selectedOrder.promoName})`
                      : ''}
                </span>
                <span className="font-mono tabular-nums text-ledger">
                  -{formatCurrency(selectedOrder.discountAmount)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-dashed border-line font-semibold">
                <span>Thực thu</span>
                <span className="font-mono tabular-nums text-[16px]">
                  {formatCurrency(selectedOrder.amount)}
                </span>
              </div>
              {selectedOrder.refundedAmount > 0 && (
                <div className="flex justify-between text-amber font-semibold">
                  <span>Đã ghi nhận hoàn tiền</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(selectedOrder.refundedAmount)}
                  </span>
                </div>
              )}
              {selectedOrder.adminNote && (
                <div className="pt-2 border-t border-line text-[12px] text-muted">
                  Ghi chú admin: <span className="text-ink">{selectedOrder.adminNote}</span>
                </div>
              )}
            </div>

            {/* Sự kiện webhook payOS */}
            <section className="space-y-2">
              <h4 className="text-[13px] font-semibold text-ink">
                Sự kiện Webhook payOS ({selectedOrder.events.length})
              </h4>
              {selectedOrder.events.length === 0 ? (
                <div className="rounded-[8px] border border-line bg-paper px-3.5 py-3 text-[12px] text-muted">
                  Chưa nhận sự kiện webhook nào cho đơn này.
                </div>
              ) : (
                <div className="rounded-[8px] border border-line divide-y divide-line overflow-hidden">
                  {selectedOrder.events.map((ev) => (
                    <div
                      key={ev.reference}
                      className="px-3.5 py-2.5 text-[12px] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-ink truncate">
                          {ev.reference}
                        </div>
                        <div className="text-muted font-mono">
                          {formatDateTimeDisplay(ev.receivedAt)}
                        </div>
                      </div>
                      <span className="font-mono font-semibold text-ledger tabular-nums shrink-0">
                        {formatCurrency(ev.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Thao tác xử lý */}
            <section className="rounded-[10px] border border-line p-4 space-y-3">
              <div className="text-[13px] font-semibold text-ink">
                Thao tác quản trị
              </div>

              {selectedOrder.status !== 'paid' && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      setPendingAction({ type: 'activate', order: selectedOrder })
                    }
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Kích hoạt tay lên Pro
                  </Button>

                  {selectedOrder.status !== 'cancelled' && (
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() =>
                        setPendingAction({ type: 'cancel', order: selectedOrder })
                      }
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Huỷ đơn
                    </Button>
                  )}
                </div>
              )}

              {selectedOrder.status === 'paid' && (
                <div className="space-y-2">
                  <label className="block text-[12px] text-muted">
                    Ghi nhận số tiền đã hoàn cho khách (VNĐ)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={selectedOrder.amount}
                      value={refundInput}
                      onChange={(e) => setRefundInput(e.target.value)}
                      className="h-9 flex-1 px-3 rounded-[8px] border border-line bg-surface font-mono text-[13px]"
                    />
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() =>
                        setPendingAction({
                          type: 'mark_refund',
                          order: selectedOrder,
                          refundAmount: Math.max(
                            0,
                            Math.min(
                              selectedOrder.amount,
                              Math.trunc(Number(refundInput) || 0)
                            )
                          ),
                        })
                      }
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Ghi nhận hoàn tiền
                    </Button>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </Drawer>

      {modalConfig && (
        <ConfirmDiffModal
          open={Boolean(pendingAction)}
          onClose={() => setPendingAction(null)}
          title={modalConfig.title}
          changes={modalConfig.changes}
          confirmLabel={modalConfig.confirmLabel}
          confirmVariant={modalConfig.variant}
          loading={submitting}
          onConfirm={executeOrderAction}
        />
      )}
    </div>
  );
}
