'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CalendarClock,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  adminCancelScheduledPriceAction,
  adminSchedulePriceAction,
  adminUpdatePlanAction,
  previewPlanLimitImpactAction,
} from '@/lib/admin/actions';
import type {
  AdminPlanRow,
  AdminPriceRow,
  LimitImpactPreview,
} from '@/lib/admin/types';
import type { BillingCycle, PlanFeatures } from '@/lib/config/types';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { UnsavedChangesBar } from './UnsavedChangesBar';
import { ConfirmDiffModal, type DiffChangeRow } from './ConfirmDiffModal';
import { AppliedStamp } from './AppliedStamp';
import { PricingCardPreview } from './PricingCardPreview';
import { formatCurrency, formatDateTimeDisplay } from '@/lib/utils/format';

interface AdminPlansClientProps {
  initialPlans: AdminPlanRow[];
  initialPrices: AdminPriceRow[];
}

const FEATURE_LABELS: Array<{ key: keyof PlanFeatures; label: string }> = [
  { key: 'view_table', label: 'Chế độ xem Dạng bảng (view_table)' },
  { key: 'raw_sheet', label: 'Xem Sheet Excel gốc (raw_sheet)' },
  { key: 'custom_export', label: 'Xuất báo cáo tuỳ chỉnh (custom_export)' },
  { key: 'search_sheets', label: 'Tìm hoá đơn thiếu ở sheet khác (search_sheets)' },
  {
    key: 'edit_invoice_identity',
    label: 'Sửa Số HĐ, Ký hiệu, MST bán sau khi lưu',
  },
];

function formatNullableNum(n: number | null, unit: string): string {
  return n === null ? 'Không giới hạn' : `${n} ${unit}`;
}

export function AdminPlansClient({
  initialPlans,
  initialPrices,
}: AdminPlansClientProps) {
  const router = useRouter();
  const initialFree = initialPlans.find((p) => p.code === 'free')!;
  const initialPro = initialPlans.find((p) => p.code === 'pro')!;

  const activeMonthPrice =
    initialPrices.find((p) => p.cycle === 'month' && p.state === 'active')
      ?.amount ?? 0;
  const activeYearPrice =
    initialPrices.find((p) => p.cycle === 'year' && p.state === 'active')
      ?.amount ?? 0;

  // Draft cho gói đang chọn chỉnh sửa ('free' | 'pro')
  const [editingCode, setEditingCode] = useState<'free' | 'pro'>('free');
  const sourcePlan = editingCode === 'free' ? initialFree : initialPro;

  const [name, setName] = useState(sourcePlan.name);
  const [invoiceLimitStr, setInvoiceLimitStr] = useState(
    sourcePlan.invoiceLimit === null ? '' : String(sourcePlan.invoiceLimit)
  );
  const [reconcileLimitStr, setReconcileLimitStr] = useState(
    sourcePlan.reconcileLimit === null ? '' : String(sourcePlan.reconcileLimit)
  );
  const [historyMonthsStr, setHistoryMonthsStr] = useState(
    sourcePlan.historyMonths === null ? '' : String(sourcePlan.historyMonths)
  );
  const [features, setFeatures] = useState<PlanFeatures>({ ...sourcePlan.features });

  // Xem trước số người bị ảnh hưởng khi hạ hạn mức Free
  const [impact, setImpact] = useState<LimitImpactPreview | null>(null);

  // Form thêm dòng giá mới / hẹn giờ áp dụng giá
  const [priceCycle, setPriceCycle] = useState<BillingCycle>('month');
  const [priceAmountStr, setPriceAmountStr] = useState(String(activeMonthPrice));
  const [priceScheduleMode, setPriceScheduleMode] = useState<'now' | 'future'>('now');
  const [priceActiveFromLocal, setPriceActiveFromLocal] = useState('');

  // Modal xác nhận & phản hồi
  const [confirmMode, setConfirmMode] = useState<
    | null
    | { kind: 'plan' }
    | { kind: 'price' }
    | { kind: 'cancel_price'; price: AdminPriceRow }
  >(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [stampKey, setStampKey] = useState(0);

  // Đồng bộ form khi đổi tab Free <-> Pro hoặc khi server refresh
  useEffect(() => {
    const src = editingCode === 'free' ? initialFree : initialPro;
    setName(src.name);
    setInvoiceLimitStr(src.invoiceLimit === null ? '' : String(src.invoiceLimit));
    setReconcileLimitStr(src.reconcileLimit === null ? '' : String(src.reconcileLimit));
    setHistoryMonthsStr(src.historyMonths === null ? '' : String(src.historyMonths));
    setFeatures({ ...src.features });
    setImpact(null);
  }, [editingCode, initialFree, initialPro]);

  const parsedInvoiceLimit =
    invoiceLimitStr.trim() === '' ? null : Math.max(0, Math.trunc(Number(invoiceLimitStr) || 0));
  const parsedReconcileLimit =
    reconcileLimitStr.trim() === ''
      ? null
      : Math.max(0, Math.trunc(Number(reconcileLimitStr) || 0));
  const parsedHistoryMonths =
    historyMonthsStr.trim() === ''
      ? null
      : Math.max(0, Math.trunc(Number(historyMonthsStr) || 0));

  const isLoweringFreeLimit =
    editingCode === 'free' &&
    ((parsedInvoiceLimit !== null &&
      (initialFree.invoiceLimit === null ||
        parsedInvoiceLimit < initialFree.invoiceLimit)) ||
      (parsedReconcileLimit !== null &&
        (initialFree.reconcileLimit === null ||
          parsedReconcileLimit < initialFree.reconcileLimit)));

  // Gọi máy chủ xem trước số người bị ảnh hưởng mỗi khi hạ hạn mức Free
  useEffect(() => {
    if (!isLoweringFreeLimit) {
      setImpact(null);
      return;
    }
    const timer = setTimeout(() => {
      void previewPlanLimitImpactAction({
        planCode: 'free',
        invoiceLimit: parsedInvoiceLimit,
        reconcileLimit: parsedReconcileLimit,
      }).then((res) => {
        if (res.ok) setImpact(res.data);
      });
    }, 280);
    return () => clearTimeout(timer);
  }, [isLoweringFreeLimit, parsedInvoiceLimit, parsedReconcileLimit]);

  const planChanges = useMemo<DiffChangeRow[]>(() => {
    const diffs: DiffChangeRow[] = [];
    if (name.trim() !== sourcePlan.name) {
      diffs.push({ label: 'Tên gói', before: sourcePlan.name, after: name.trim() });
    }
    if (parsedInvoiceLimit !== sourcePlan.invoiceLimit) {
      diffs.push({
        label: 'Hạn mức hoá đơn',
        before: formatNullableNum(sourcePlan.invoiceLimit, 'HĐ'),
        after: formatNullableNum(parsedInvoiceLimit, 'HĐ'),
      });
    }
    if (parsedReconcileLimit !== sourcePlan.reconcileLimit) {
      diffs.push({
        label: 'Hạn mức đối chiếu',
        before: formatNullableNum(sourcePlan.reconcileLimit, 'lượt'),
        after: formatNullableNum(parsedReconcileLimit, 'lượt'),
      });
    }
    if (parsedHistoryMonths !== sourcePlan.historyMonths) {
      diffs.push({
        label: 'Lịch sử đối chiếu',
        before: formatNullableNum(sourcePlan.historyMonths, 'tháng'),
        after: formatNullableNum(parsedHistoryMonths, 'tháng'),
      });
    }
    for (const f of FEATURE_LABELS) {
      if (features[f.key] !== sourcePlan.features[f.key]) {
        diffs.push({
          label: f.label,
          before: sourcePlan.features[f.key] ? 'Bật' : 'Tắt',
          after: features[f.key] ? 'Bật' : 'Tắt',
        });
      }
    }
    return diffs;
  }, [
    name,
    parsedInvoiceLimit,
    parsedReconcileLimit,
    parsedHistoryMonths,
    features,
    sourcePlan,
  ]);

  const resetPlanDraft = () => {
    setName(sourcePlan.name);
    setInvoiceLimitStr(sourcePlan.invoiceLimit === null ? '' : String(sourcePlan.invoiceLimit));
    setReconcileLimitStr(
      sourcePlan.reconcileLimit === null ? '' : String(sourcePlan.reconcileLimit)
    );
    setHistoryMonthsStr(
      sourcePlan.historyMonths === null ? '' : String(sourcePlan.historyMonths)
    );
    setFeatures({ ...sourcePlan.features });
  };

  const parsedNewPrice = Math.max(0, Math.trunc(Number(priceAmountStr) || 0));
  const previewMonthAmount =
    priceCycle === 'month' && priceAmountStr.trim() !== ''
      ? parsedNewPrice
      : activeMonthPrice;
  const previewYearAmount =
    priceCycle === 'year' && priceAmountStr.trim() !== ''
      ? parsedNewPrice
      : activeYearPrice;

  const previewFreePlan =
    editingCode === 'free'
      ? {
          name: name.trim() || initialFree.name,
          invoiceLimit: parsedInvoiceLimit,
          reconcileLimit: parsedReconcileLimit,
          historyMonths: parsedHistoryMonths,
          features,
        }
      : initialFree;

  const previewProPlan =
    editingCode === 'pro'
      ? {
          name: name.trim() || initialPro.name,
          invoiceLimit: parsedInvoiceLimit,
          reconcileLimit: parsedReconcileLimit,
          historyMonths: parsedHistoryMonths,
          features,
        }
      : initialPro;

  const handleConfirmSubmit = async (reason: string) => {
    if (!confirmMode) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      if (confirmMode.kind === 'plan') {
        const res = await adminUpdatePlanAction({
          code: editingCode,
          name: name.trim() || sourcePlan.name,
          invoiceLimit: parsedInvoiceLimit,
          reconcileLimit: parsedReconcileLimit,
          historyMonths: parsedHistoryMonths,
          features,
          reason,
        });
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
      } else if (confirmMode.kind === 'price') {
        const activeFromIso =
          priceScheduleMode === 'future' && priceActiveFromLocal
            ? new Date(priceActiveFromLocal).toISOString()
            : new Date().toISOString();
        const res = await adminSchedulePriceAction({
          planCode: 'pro',
          cycle: priceCycle,
          amount: parsedNewPrice,
          activeFromIso,
          reason,
        });
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
      } else {
        const res = await adminCancelScheduledPriceAction({
          priceId: confirmMode.price.id,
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
        <h1 className="app-page-title">Gói dịch vụ &amp; Bảng giá</h1>
        <p className="app-subtext mt-1">
          Sửa hạn mức, bật/tắt tính năng, cập nhật hoặc hẹn giờ áp dụng giá mới. Lưu xong sẽ
          tự làm mới cache trang chủ &amp; /pricing ngay lập tức.
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-[10px] border border-stamp-border bg-stamp-soft px-4 py-3 text-[13px] text-stamp">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Cột trái: Sửa gói + Hẹn giờ giá + Lịch sử giá */}
        <div className="xl:col-span-7 space-y-6">
          {/* 1. Chỉnh sửa gói Free / Pro */}
          <Card>
            <CardHeader
              title="Hạn mức & Tính năng theo gói"
              description="Để trống ô hạn mức nếu muốn đặt là Không giới hạn. Hạ hạn mức không xoá dữ liệu cũ, chỉ chặn thêm mới."
              actions={
                <div className="inline-flex rounded-[8px] border border-line bg-paper p-0.5 text-[12px]">
                  {(['free', 'pro'] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setEditingCode(code)}
                      className={
                        editingCode === code
                          ? 'px-3 py-1 rounded-[6px] bg-ink text-[#FFFDF8] font-semibold cursor-pointer'
                          : 'px-3 py-1 rounded-[6px] text-muted hover:text-ink font-medium cursor-pointer'
                      }
                    >
                      {code === 'free' ? 'Gói Free' : 'Gói Pro'}
                    </button>
                  ))}
                </div>
              }
            />
            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12px] font-semibold text-muted mb-1">
                    Tên hiển thị gói
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-muted mb-1">
                    Lịch sử đối chiếu (tháng — trống = không giới hạn)
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Không giới hạn"
                    value={historyMonthsStr}
                    onChange={(e) => setHistoryMonthsStr(e.target.value)}
                    className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface font-mono text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-muted mb-1">
                    Hạn mức hoá đơn (trống = không giới hạn)
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Không giới hạn"
                    value={invoiceLimitStr}
                    onChange={(e) => setInvoiceLimitStr(e.target.value)}
                    className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface font-mono text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-muted mb-1">
                    Hạn mức lượt đối chiếu (trống = không giới hạn)
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Không giới hạn"
                    value={reconcileLimitStr}
                    onChange={(e) => setReconcileLimitStr(e.target.value)}
                    className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface font-mono text-[13px]"
                  />
                </div>
              </div>

              {/* Cảnh báo xem trước số người bị ảnh hưởng khi hạ hạn mức */}
              {isLoweringFreeLimit && impact && (
                <div className="rounded-[10px] border border-amber-border bg-amber-soft/75 p-3.5 flex items-start gap-2.5 text-[13px]">
                  <AlertTriangle className="w-4 h-4 text-amber shrink-0 mt-0.5" />
                  <div className="text-ink leading-relaxed">
                    <strong>Xem trước ảnh hưởng khi hạ hạn mức Free:</strong> có{' '}
                    <strong className="font-mono text-stamp">
                      {impact.affectedTotal} tài khoản Free
                    </strong>{' '}
                    sẽ bị chặn thêm mới ngay ({impact.affectedInvoices} chạm mức hoá đơn,{' '}
                    {impact.affectedReconciles} chạm mức đối chiếu). Dữ liệu đã lưu của họ
                    vẫn giữ nguyên.
                  </div>
                </div>
              )}

              {/* Công tắc tính năng */}
              <div className="space-y-2 pt-2 border-t border-line">
                <div className="text-[12px] font-semibold text-muted uppercase">
                  Tính năng mở khoá của gói {editingCode.toUpperCase()}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {FEATURE_LABELS.map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center gap-2.5 rounded-[8px] border border-line bg-paper px-3 py-2 text-[13px] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={features[item.key]}
                        onChange={(e) =>
                          setFeatures((prev) => ({
                            ...prev,
                            [item.key]: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 accent-ledger"
                      />
                      <span className="text-ink">{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {editingCode === 'pro' && (
                <p className="text-[12px] text-muted">
                  Lưu ý bảo vệ người mua: tài khoản đang trả Pro giữ nguyên bộ quyền lợi đã
                  mua (<code>features_snapshot</code>) cho tới hết kỳ hiện tại.
                </p>
              )}
            </CardContent>
          </Card>

          {/* 2. Đổi giá / Hẹn giờ áp dụng giá mới (chỉ thêm dòng mới) */}
          <Card>
            <CardHeader
              title="Cập nhật hoặc hẹn giờ giá gói Pro"
              description="Đổi giá luôn tạo dòng mới trong bảng prices, không sửa dòng cũ. Đơn đang chờ giữ nguyên số tiền."
            />
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[12px] font-semibold text-muted mb-1">
                    Chu kỳ
                  </label>
                  <Select
                    size="sm"
                    value={priceCycle}
                    ariaLabel="Chọn chu kỳ giá"
                    triggerClassName="h-9 sm:h-9"
                    onChange={(val) => {
                      const nextCycle = val as BillingCycle;
                      setPriceCycle(nextCycle);
                      setPriceAmountStr(
                        String(nextCycle === 'year' ? activeYearPrice : activeMonthPrice)
                      );
                    }}
                    options={[
                      { value: 'month', label: 'Pro Tháng (month)' },
                      { value: 'year', label: 'Pro Năm (year)' },
                    ]}
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-semibold text-muted mb-1">
                    Giá mới (VNĐ)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={priceAmountStr}
                    onChange={(e) => setPriceAmountStr(e.target.value)}
                    className="w-full h-9 px-3 rounded-[8px] border border-line-strong bg-surface font-mono text-[13px] focus:border-ledger focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-semibold text-muted mb-1">
                    Thời điểm áp dụng
                  </label>
                  <Select
                    size="sm"
                    value={priceScheduleMode}
                    ariaLabel="Chọn thời điểm áp dụng giá"
                    triggerClassName="h-9 sm:h-9"
                    onChange={(val) =>
                      setPriceScheduleMode(val as 'now' | 'future')
                    }
                    options={[
                      { value: 'now', label: 'Áp dụng ngay' },
                      { value: 'future', label: 'Hẹn giờ tương lai' },
                    ]}
                  />
                </div>
              </div>

              {priceScheduleMode === 'future' && (
                <div>
                  <label className="block text-[12px] font-semibold text-muted mb-1">
                    Chọn ngày giờ bắt đầu áp dụng
                  </label>
                  <input
                    type="datetime-local"
                    value={priceActiveFromLocal}
                    onChange={(e) => setPriceActiveFromLocal(e.target.value)}
                    className="h-9 px-3 rounded-[8px] border border-line bg-surface font-mono text-[13px]"
                  />
                </div>
              )}

              <Button
                variant="primary"
                size="sm"
                disabled={
                  priceScheduleMode === 'future' && !priceActiveFromLocal
                }
                onClick={() => setConfirmMode({ kind: 'price' })}
              >
                {priceScheduleMode === 'future' ? (
                  <CalendarClock className="w-3.5 h-3.5" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                {priceScheduleMode === 'future'
                  ? 'Hẹn giờ áp dụng giá mới'
                  : 'Áp dụng mức giá mới ngay'}
              </Button>

              {/* Lịch sử giá */}
              <div className="pt-3 border-t border-line">
                <div className="text-[12px] font-semibold text-muted uppercase mb-2">
                  Lịch sử &amp; lịch hẹn giá (prices)
                </div>
                <div className="rounded-[10px] border border-line overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[12px]">
                    <thead>
                      <tr className="bg-paper border-b border-line text-muted">
                        <th className="py-2 px-3 font-semibold">Chu kỳ</th>
                        <th className="py-2 px-3 font-semibold">Số tiền</th>
                        <th className="py-2 px-3 font-semibold">Hiệu lực từ</th>
                        <th className="py-2 px-3 font-semibold">Trạng thái</th>
                        <th className="py-2 px-3 font-semibold text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {initialPrices.map((pr) => (
                        <tr key={pr.id} className="h-10">
                          <td className="px-3 font-medium">
                            {pr.cycle === 'year' ? 'Pro Năm' : 'Pro Tháng'}
                          </td>
                          <td className="px-3 font-mono font-semibold tabular-nums">
                            {formatCurrency(pr.amount)}
                          </td>
                          <td className="px-3 font-mono text-muted">
                            {formatDateTimeDisplay(pr.activeFrom)}
                          </td>
                          <td className="px-3">
                            {pr.state === 'active' && (
                              <Badge tone="success">Đang áp dụng</Badge>
                            )}
                            {pr.state === 'scheduled' && (
                              <Badge tone="info">Hẹn giờ</Badge>
                            )}
                            {pr.state === 'past' && (
                              <Badge tone="neutral">Lịch sử</Badge>
                            )}
                          </td>
                          <td className="px-3 text-right">
                            {pr.state === 'scheduled' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmMode({ kind: 'cancel_price', price: pr })
                                }
                                className="inline-flex items-center gap-1 text-stamp hover:underline cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Huỷ lịch
                              </button>
                            ) : (
                              <span className="text-muted/60">Bất biến</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Cột phải: Khung xem trước thẻ giá như người dùng thấy */}
        <div className="xl:col-span-5 xl:sticky xl:top-6">
          <PricingCardPreview
            freePlan={previewFreePlan}
            proPlan={previewProPlan}
            monthAmount={previewMonthAmount}
            yearAmount={previewYearAmount}
          />
        </div>
      </div>

      {/* Thanh "Có thay đổi chưa lưu" trượt lên từ đáy */}
      <UnsavedChangesBar
        visible={planChanges.length > 0}
        changeCount={planChanges.length}
        onDiscard={resetPlanDraft}
        onSave={() => setConfirmMode({ kind: 'plan' })}
        saving={saving}
      />

      {/* Hộp xác nhận cũ -> mới + lý do */}
      <ConfirmDiffModal
        open={Boolean(confirmMode)}
        onClose={() => setConfirmMode(null)}
        title={
          confirmMode?.kind === 'plan'
            ? `Xác nhận cập nhật gói ${editingCode.toUpperCase()}`
            : confirmMode?.kind === 'price'
              ? `Xác nhận tạo giá mới cho ${priceCycle === 'year' ? 'Pro Năm' : 'Pro Tháng'}`
              : 'Xác nhận huỷ mức giá hẹn giờ'
        }
        changes={
          confirmMode?.kind === 'plan'
            ? planChanges
            : confirmMode?.kind === 'price'
              ? [
                  {
                    label: `Giá ${priceCycle === 'year' ? 'Pro Năm' : 'Pro Tháng'}`,
                    before: formatCurrency(
                      priceCycle === 'year' ? activeYearPrice : activeMonthPrice
                    ),
                    after: formatCurrency(parsedNewPrice),
                  },
                  {
                    label: 'Hiệu lực từ',
                    before: 'Hiện tại',
                    after:
                      priceScheduleMode === 'future' && priceActiveFromLocal
                        ? priceActiveFromLocal.replace('T', ' ')
                        : 'Ngay lập tức',
                  },
                ]
              : confirmMode?.kind === 'cancel_price'
                ? [
                    {
                      label: 'Mức giá hẹn giờ',
                      before: `${formatCurrency(confirmMode.price.amount)} (${formatDateTimeDisplay(confirmMode.price.activeFrom)})`,
                      after: 'Đã huỷ',
                    },
                  ]
                : []
        }
        warningBanner={
          confirmMode?.kind === 'plan' && isLoweringFreeLimit && impact ? (
            <span>
              Hạ hạn mức Free sẽ chặn thêm mới với{' '}
              <strong className="font-mono">{impact.affectedTotal} người dùng Free</strong>{' '}
              đã vượt ngưỡng mới (dữ liệu cũ không bị xoá).
            </span>
          ) : undefined
        }
        confirmVariant={confirmMode?.kind === 'cancel_price' ? 'danger' : 'primary'}
        loading={saving}
        onConfirm={handleConfirmSubmit}
      />
    </div>
  );
}
