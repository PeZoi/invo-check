'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import QRCode from 'qrcode';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  LifeBuoy,
  LockOpen,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import {
  cancelCheckoutOrderAction,
  getCheckoutOrderStatusAction,
  type CheckoutOrderState,
} from '@/lib/billing/actions';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { formatCurrency, formatDateDisplay } from '@/lib/utils/format';

const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface CheckoutOrderViewProps {
  initialOrder: CheckoutOrderState;
  fromParam?: string;
}

function formatCountdown(msLeft: number | null): string {
  if (msLeft === null) return '--:--';
  const totalSec = Math.max(0, Math.floor(msLeft / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function CheckoutOrderView({
  initialOrder,
  fromParam,
}: CheckoutOrderViewProps) {
  const router = useRouter();
  const prefersReduced = useReducedMotion();
  const { account, refreshData } = useAppData();

  const [order, setOrder] = useState<CheckoutOrderState>(initialOrder);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'content' | 'amount' | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [pollError, setPollError] = useState<string | null>(null);
  const [msLeft, setMsLeft] = useState<number | null>(null);

  // Nếu trang vừa mở đã ở trạng thái paid (sau khi server đối soát với payOS), đồng bộ lại gói Pro cho Sidebar
  useEffect(() => {
    if (initialOrder.status === 'paid') {
      void refreshData();
    }
  }, [initialOrder.status, refreshData]);

  // Render ảnh QR sắc nét 320px từ chuỗi EMV VietQR của payOS (hỗ trợ lưu ảnh QR trên mobile)
  useEffect(() => {
    if (!order.qrCode) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    void QRCode.toDataURL(order.qrCode, {
      width: 320,
      margin: 2,
      color: {
        dark: '#14211C',
        light: '#FFFDF8',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [order.qrCode]);

  // Đồng hồ đếm ngược 1 giây khi đang chờ thanh toán
  useEffect(() => {
    if (order.status !== 'pending') return;
    const tick = () => {
      const diff = Math.max(0, new Date(order.expiresAt).getTime() - Date.now());
      setMsLeft(diff);
      if (diff <= 0) {
        setOrder((prev) =>
          prev.status === 'pending' ? { ...prev, status: 'expired' } : prev
        );
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [order.status, order.expiresAt]);

  // Polling trạng thái đơn mỗi 3 giây, dừng ngay khi xong hoặc hết hạn (mục 8)
  useEffect(() => {
    if (order.status !== 'pending') return;

    const poll = async () => {
      try {
        const res = await getCheckoutOrderStatusAction(order.orderCode);
        if (!res.ok) {
          setPollError(res.error);
          return;
        }
        setPollError(null);
        setOrder(res.order);
        if (res.order.status === 'paid') {
          await refreshData();
        }
      } catch {
        setPollError('Tạm mất kết nối kiểm tra trạng thái. Hệ thống sẽ thử lại sau 3 giây.');
      }
    };

    const interval = setInterval(() => {
      void poll();
    }, 3000);

    return () => clearInterval(interval);
  }, [order.status, order.orderCode, refreshData]);

  const handleCopy = async (text: string, field: 'content' | 'amount') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // ignore
    }
  };

  const handleCancel = async () => {
    setIsCancelling(true);
    try {
      const res = await cancelCheckoutOrderAction(order.orderCode);
      if (res.ok) {
        setOrder((prev) => ({ ...prev, status: 'cancelled' }));
      }
    } finally {
      setIsCancelling(false);
    }
  };

  const supportHref = useMemo(
    () =>
      `/app/support?category=payment&subject=${encodeURIComponent(
        `Hỗ trợ đơn thanh toán ${order.transferContent}`
      )}`,
    [order.transferContent]
  );

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/pricing"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại bảng giá</span>
        </Link>
        <Link href={supportHref}>
          <Button variant="ghost" size="sm">
            <LifeBuoy className="w-4 h-4" strokeWidth={1.85} />
            Tạo ticket hỗ trợ thanh toán
          </Button>
        </Link>
      </div>

      {/* Ghi chú nếu quay về từ trang payOS nhưng webhook chưa kịp tới */}
      {fromParam === 'return' && order.status === 'pending' && (
        <div className="rounded-[12px] border border-ledger-border bg-ledger-soft/70 px-4 py-3 text-[13px] text-ink">
          Cảm ơn bạn đã chuyển khoản. Hệ thống đang chờ xác nhận chính thức từ ngân hàng qua
          payOS (thường mất 3–15 giây) và sẽ tự động kích hoạt Pro ngay khi nhận tín hiệu.
        </div>
      )}

      {pollError && (
        <div className="rounded-[12px] border border-amber-border bg-amber-soft px-4 py-3 text-[13px] text-amber">
          {pollError}
        </div>
      )}

      {/* Bố cục Desktop 2 cột: Trái tóm tắt tờ hoá đơn, Phải khung QR 320px */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-6 items-start">
        {/* CỘT TRÁI: Tóm tắt đơn dạng tờ hoá đơn */}
        <div className="drop-shadow-[0_12px_28px_rgb(20_33_28/0.07)]">
          <div className="rounded-t-[12px] border border-b-0 border-line bg-surface p-6 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
                  PHIẾU THANH TOÁN INVOCHECK
                </p>
                <h1 className="text-[22px] font-semibold text-ink mt-1">
                  {order.planName}
                </h1>
              </div>

              {order.status === 'paid' && <Badge tone="success">Đã thanh toán</Badge>}
              {order.status === 'pending' && <Badge tone="warning">Chờ thanh toán</Badge>}
              {order.status === 'expired' && <Badge tone="neutral">Hết hạn</Badge>}
              {order.status === 'cancelled' && <Badge tone="neutral">Đã huỷ</Badge>}
              {order.status === 'review' && <Badge tone="danger">Cần kiểm tra</Badge>}
            </div>

            <div className="space-y-3 pt-3 border-t border-dashed border-line text-[14px]">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-muted">Tài khoản nhận gói</span>
                <span className="flex-1 border-b border-dotted border-line-strong mx-1" />
                <span className="font-mono font-semibold text-ink">
                  {account?.username || '—'}
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-2">
                <span className="text-muted">Mã đơn hàng</span>
                <span className="flex-1 border-b border-dotted border-line-strong mx-1" />
                <span className="font-mono font-semibold text-ink">
                  {order.transferContent}
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-2">
                <span className="text-muted">Chu kỳ</span>
                <span className="flex-1 border-b border-dotted border-line-strong mx-1" />
                <span className="font-medium text-ink">
                  {order.cycle === 'year' ? '12 tháng (cộng nối tiếp)' : '1 tháng (cộng nối tiếp)'}
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-2">
                <span className="text-muted">Nội dung chuyển khoản</span>
                <span className="flex-1 border-b border-dotted border-line-strong mx-1" />
                <span className="inline-flex items-center gap-1.5">
                  <strong className="font-mono text-ledger font-semibold">
                    {order.transferContent}
                  </strong>
                  <button
                    type="button"
                    onClick={() => void handleCopy(order.transferContent, 'content')}
                    aria-label="Sao chép nội dung chuyển khoản"
                    className="p-1 rounded hover:bg-paper text-muted hover:text-ink cursor-pointer"
                  >
                    {copiedField === 'content' ? (
                      <Check className="w-3.5 h-3.5 text-ledger" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </span>
              </div>
            </div>

            <div className="pt-4 border-t border-dashed border-line space-y-2">
              {order.discountAmount > 0 && (
                <div className="flex items-baseline justify-between gap-2 text-[13px]">
                  <span className="text-muted">
                    Giá gốc{' '}
                    <span className="font-mono line-through">
                      {formatCurrency(order.listAmount)}
                    </span>
                  </span>
                  <span className="font-mono font-semibold text-ledger">
                    Giảm {formatCurrency(order.discountAmount)}
                  </span>
                </div>
              )}
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-[12px] uppercase tracking-[0.08em] text-muted">
                  SỐ TIỀN CHÍNH XÁC
                </span>
                <div className="inline-flex items-center gap-2">
                  <span className="font-mono text-[28px] font-semibold text-ink tabular-nums">
                    {formatCurrency(order.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy(String(order.amount), 'amount')}
                    aria-label="Sao chép số tiền"
                    className="p-1.5 rounded-[6px] border border-line bg-paper text-muted hover:text-ink cursor-pointer"
                  >
                    {copiedField === 'amount' ? (
                      <Check className="w-4 h-4 text-ledger" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            {order.status === 'pending' && (
              <div className="pt-2 flex flex-wrap items-center gap-2">
                {order.checkoutUrl && (
                  <a
                    href={order.checkoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1"
                  >
                    <Button variant="secondary" size="md" className="w-full">
                      <ExternalLink className="w-4 h-4" strokeWidth={1.85} />
                      Mở trang thanh toán payOS
                    </Button>
                  </a>
                )}
                <Button
                  variant="ghost"
                  size="md"
                  disabled={isCancelling}
                  onClick={() => void handleCancel()}
                >
                  {isCancelling ? 'Đang huỷ...' : 'Huỷ đơn'}
                </Button>
              </div>
            )}

            <p className="text-[12px] text-muted leading-relaxed">
              Vui lòng giữ nguyên số tiền và nội dung chuyển khoản{' '}
              <strong className="font-mono text-ink">{order.transferContent}</strong> để
              gói Pro được kích hoạt tự động. Gói không tự gia hạn sau khi hết kỳ.
            </p>
          </div>
          <svg
            viewBox="0 0 360 12"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="w-full h-3 block"
          >
            <path
              d="M0 0 H360 V2 L351 12 L342 2 L333 12 L324 2 L315 12 L306 2 L297 12 L288 2 L279 12 L270 2 L261 12 L252 2 L243 12 L234 2 L225 12 L216 2 L207 12 L198 2 L189 12 L180 2 L171 12 L162 2 L153 12 L144 2 L135 12 L126 2 L117 12 L108 2 L99 12 L90 2 L81 12 L72 2 L63 12 L54 2 L45 12 L36 2 L27 12 L18 2 L9 12 L0 2 Z"
              fill="#FFFDF8"
            />
          </svg>
        </div>

        {/* CỘT PHẢI: Khung QR 320px hoặc Trạng thái kết quả */}
        <div className="rounded-[12px] border border-line bg-surface p-6 flex flex-col items-center text-center space-y-4 shadow-[0_1px_2px_rgb(20_33_28/0.05)]">
          {order.status === 'pending' && (
            <>
              <div className="flex items-center justify-between w-full text-[13px]">
                <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                  <span>Đang chờ chuyển khoản</span>
                  {/* Ba chấm lặp 1.2s (mục 9) */}
                  <span className="inline-flex gap-0.5" aria-hidden="true">
                    {[0, 1, 2].map((i) => (
                      <motion.span
                        key={i}
                        className="w-1 h-1 rounded-full bg-ledger"
                        animate={
                          prefersReduced
                            ? { opacity: 1 }
                            : { opacity: [0.25, 1, 0.25] }
                        }
                        transition={
                          prefersReduced
                            ? { duration: 0 }
                            : {
                                duration: 1.2,
                                repeat: Infinity,
                                delay: i * 0.2,
                                ease: 'easeInOut',
                              }
                        }
                      />
                    ))}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 font-mono font-semibold text-amber tabular-nums">
                  <Clock className="w-3.5 h-3.5" />
                  {formatCountdown(msLeft)}
                </span>
              </div>

              {/* Khung QR 320px kèm hiệu ứng vạch quét 1 lần 900ms (mục 9) */}
              <div className="relative w-full max-w-[320px] aspect-square rounded-[12px] border border-line bg-surface p-3 overflow-hidden flex items-center justify-center">
                {qrDataUrl ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrDataUrl}
                      alt={`Mã QR chuyển khoản cho đơn ${order.transferContent}`}
                      className="w-full h-full object-contain rounded-[6px]"
                    />
                    {!prefersReduced && (
                      <motion.div
                        aria-hidden="true"
                        initial={{ y: '-10%', opacity: 0.9 }}
                        animate={{ y: '105%', opacity: 0 }}
                        transition={{ duration: 0.9, ease: LEDGER_EASE }}
                        className="pointer-events-none absolute inset-x-2 top-0 h-1 rounded-full bg-ledger shadow-[0_0_16px_3px_rgba(15,92,69,0.45)]"
                      />
                    )}
                  </>
                ) : (
                  <span className="text-[13px] text-muted">Đang vẽ mã QR...</span>
                )}
              </div>

              {/* Nút lưu ảnh QR cho mobile & sao chép nhanh */}
              <div className="w-full flex flex-col sm:flex-row items-center gap-2">
                {qrDataUrl && (
                  <a
                    href={qrDataUrl}
                    download={`invocheck-qr-${order.transferContent}.png`}
                    className="w-full sm:flex-1"
                  >
                    <Button variant="primary" size="md" className="w-full">
                      <Download className="w-4 h-4" strokeWidth={1.85} />
                      Lưu ảnh QR
                    </Button>
                  </a>
                )}
                <Button
                  variant="secondary"
                  size="md"
                  className="w-full sm:w-auto"
                  onClick={() => void handleCopy(order.transferContent, 'content')}
                >
                  <Copy className="w-4 h-4" strokeWidth={1.85} />
                  {copiedField === 'content' ? 'Đã chép mã' : 'Chép nội dung'}
                </Button>
              </div>

              <p className="text-[12px] text-muted">
                Mở app ngân hàng bất kỳ, chọn Quét mã QR (VietQR). Trạng thái tự cập nhật mỗi
                3 giây.
              </p>
            </>
          )}

          {order.status === 'paid' && (
            <div className="py-6 space-y-4 w-full">
              {/* Con dấu ĐÃ THANH TOÁN đóng xuống scale 1.6 -> 1, spring 420/22 + ổ khoá mở (mục 9) */}
              <motion.div
                initial={
                  prefersReduced
                    ? { scale: 1, opacity: 1 }
                    : { scale: 1.6, opacity: 0, rotate: -10 }
                }
                animate={{ scale: 1, opacity: 1, rotate: -6 }}
                transition={
                  prefersReduced
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 420, damping: 22 }
                }
                className="inline-flex items-center gap-2 rounded-[10px] border-2 border-ledger bg-ledger-soft px-4 py-2 font-mono text-[15px] font-bold tracking-[0.12em] text-ledger uppercase"
              >
                <LockOpen className="w-5 h-5" strokeWidth={2.2} />
                <span>ĐÃ THANH TOÁN</span>
              </motion.div>

              <div className="space-y-1">
                <h2 className="text-[19px] font-semibold text-ink">
                  Tài khoản của bạn đã lên Pro!
                </h2>
                <p className="text-[13px] text-muted">
                  {order.proEndsAt
                    ? `Thời hạn sử dụng đến ngày ${formatDateDisplay(order.proEndsAt.slice(0, 10))}.`
                    : 'Toàn bộ giới hạn hoá đơn, đối chiếu và chế độ xem đã được mở khoá.'}
                </p>
              </div>

              <div className="pt-2 flex flex-col gap-2">
                <Link href="/app/reconcile">
                  <Button variant="primary" size="md" className="w-full">
                    Bắt đầu đối chiếu ngay
                  </Button>
                </Link>
                <Link href="/app">
                  <Button variant="secondary" size="md" className="w-full">
                    Về Tổng quan
                  </Button>
                </Link>
              </div>
            </div>
          )}

          {order.status === 'expired' && (
            <div className="py-6 space-y-4 w-full">
              <div className="w-12 h-12 mx-auto rounded-full bg-surface-subtle text-muted flex items-center justify-center">
                <Clock className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-[18px] font-semibold text-ink">Đơn thanh toán đã hết hạn</h2>
                <p className="text-[13px] text-muted">
                  Đừng chuyển khoản vào mã QR này nữa. Nếu bạn vừa chuyển khoản kịp trước khi
                  hết hạn, hãy tạo ticket hỗ trợ kèm mã đơn{' '}
                  <strong className="font-mono text-ink">{order.transferContent}</strong>.
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => router.push(`/app/checkout?cycle=${order.cycle}`)}
                >
                  <RefreshCw className="w-4 h-4" />
                  Tạo mã QR mới
                </Button>
                <Link href={supportHref}>
                  <Button variant="secondary" size="md" className="w-full">
                    <LifeBuoy className="w-4 h-4" />
                    Tạo ticket hỗ trợ
                  </Button>
                </Link>
              </div>
            </div>
          )}

          {order.status === 'cancelled' && (
            <div className="py-6 space-y-4 w-full">
              <div className="w-12 h-12 mx-auto rounded-full bg-surface-subtle text-muted flex items-center justify-center">
                <XCircle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-[18px] font-semibold text-ink">Đơn thanh toán đã huỷ</h2>
                <p className="text-[13px] text-muted">
                  Bạn có thể tạo đơn mới bất cứ lúc nào khi sẵn sàng nâng cấp Pro.
                </p>
              </div>
              <Button
                variant="primary"
                size="md"
                onClick={() => router.push(`/app/checkout?cycle=${order.cycle}`)}
              >
                Tạo đơn mới
              </Button>
            </div>
          )}

          {order.status === 'review' && (
            <div className="py-6 space-y-4 w-full">
              <div className="w-12 h-12 mx-auto rounded-full bg-stamp-soft text-stamp flex items-center justify-center">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-[18px] font-semibold text-stamp">
                  Đơn đang chờ kiểm tra số tiền
                </h2>
                <p className="text-[13px] text-muted leading-relaxed">
                  Hệ thống nhận thấy số tiền chuyển khoản khác với giá trị đơn hàng (
                  {formatCurrency(order.amount)}). Hãy tạo ticket hỗ trợ kèm mã đơn{' '}
                  <strong className="font-mono text-ink">{order.transferContent}</strong> để
                  chúng tôi đối soát và kích hoạt thủ công cho bạn.
                </p>
              </div>
              <Link href={supportHref}>
                <Button variant="danger" size="md" className="w-full">
                  <LifeBuoy className="w-4 h-4" />
                  Tạo ticket hỗ trợ ngay
                </Button>
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
