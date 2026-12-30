'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Check, ChevronDown, Lock, Minus } from 'lucide-react';
import { PRO_PLANS, type BillingCycle } from '@/lib/billing/plans';
import { RollingNumber } from '@/components/ui/RollingNumber';
import { formatNumber } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface PricingContentProps {
  isAuthenticated: boolean;
}

const FREE_ITEMS = [
  { label: 'Hoá đơn lưu trữ', value: '30 (trọn đời)' },
  { label: 'Lượt đối chiếu Excel', value: '2 (trọn đời)' },
  { label: 'Chế độ xem kết quả', value: 'Dải đối chiếu' },
  { label: 'Lịch sử đối chiếu', value: '2 tháng gần nhất' },
  { label: 'Xuất Excel & copy kế toán', value: 'Có' },
  { label: 'Dùng nhiều máy, sao lưu & xoá', value: 'Có' },
];

const PRO_ITEMS = [
  { label: 'Hoá đơn lưu trữ', value: 'Không giới hạn' },
  { label: 'Lượt đối chiếu Excel', value: 'Không giới hạn' },
  { label: 'Chế độ xem kết quả', value: 'Dải · Bảng · Sheet gốc' },
  { label: 'Lịch sử đối chiếu', value: 'Toàn bộ' },
  { label: 'Tìm hoá đơn thiếu ở sheet khác', value: 'Mở khoá' },
  { label: 'Sửa Số HĐ, Ký hiệu, MST bán', value: 'Có' },
];

const COMPARISON_ROWS: Array<{
  feature: string;
  free: string;
  pro: string;
  proHighlight?: boolean;
}> = [
  { feature: 'Giá dịch vụ', free: '0đ', pro: '79.000đ/tháng hoặc 790.000đ/năm' },
  { feature: 'Số hoá đơn lưu trên tài khoản', free: '30 (tính trọn đời, không reset)', pro: 'Không giới hạn', proHighlight: true },
  { feature: 'Lượt đối chiếu với Excel kế toán', free: '2 (tính trọn đời, không reset)', pro: 'Không giới hạn', proHighlight: true },
  { feature: 'Chế độ xem kết quả đối chiếu', free: 'Chỉ Dải đối chiếu (đủ mọi lỗi)', pro: 'Dải đối chiếu, Dạng bảng, Sheet Excel gốc', proHighlight: true },
  { feature: 'Lịch sử đối chiếu đã lưu', free: 'Trong 2 tháng gần nhất', pro: 'Toàn bộ thời gian' },
  { feature: 'Xuất Excel & copy tin nhắn gửi kế toán', free: 'Mẫu chuẩn', pro: 'Mẫu chuẩn' },
  { feature: 'Tìm hoá đơn thiếu ở sheet tháng khác', free: 'Khoá', pro: 'Có', proHighlight: true },
  { feature: 'Sửa số HĐ, ký hiệu, MST người bán sau khi lưu', free: 'Khoá', pro: 'Có' },
  { feature: 'Đồng bộ nhiều máy, sao lưu, khôi phục, xoá dữ liệu', free: 'Có', pro: 'Có' },
];

const PRICING_FAQS = [
  {
    q: 'Lượt miễn phí 30 hoá đơn và 2 lượt đối chiếu được tính thế nào?',
    a: 'Một hoá đơn được tính khi lưu thành công (nhập tay hay khôi phục sao lưu cũng tính như tải PDF). Hoá đơn trùng bị từ chối và không trừ lượt. Một lượt đối chiếu là một tổ hợp mới gồm Kỳ + file Excel + Sheet: bạn lọc, đổi tên KD, đổi Trước/Sau VAT hay xem lại kết quả đã lưu đều không tính thêm lượt.',
  },
  {
    q: 'Xoá hoá đơn có được hoàn lượt miễn phí không?',
    a: 'Không. Hạn mức Free tính trọn đời theo tài khoản để tránh tạo/xoá vòng lặp. Tuy nhiên nếu đối chiếu bị lỗi mạng hoặc lỗi kỹ thuật, hệ thống không trừ lượt.',
  },
  {
    q: 'Gói Pro có tự động gia hạn hay trừ tiền thẻ không?',
    a: 'Không. Bạn thanh toán bằng chuyển khoản QR qua payOS theo từng kỳ 1 tháng hoặc 1 năm. Khi gần hết hạn, bạn chủ động gia hạn nếu thấy tiếp tục cần thiết — thời hạn mới được cộng nối tiếp vào ngày hết hạn hiện tại.',
  },
  {
    q: 'Khi hết hạn Pro thì dữ liệu hoá đơn của tôi có bị mất không?',
    a: 'Không bao giờ mất. Toàn bộ hoá đơn và dữ liệu của bạn vẫn giữ nguyên; bạn vẫn xem, xuất Excel sao lưu và xoá bình thường. Việc thêm mới hoặc đối chiếu tổ hợp mới sẽ áp theo hạn mức Free với bộ đếm đã dùng.',
  },
  {
    q: 'Chính sách hoàn tiền như thế nào?',
    a: '[TODO — Chủ sản phẩm điền chính sách hoàn tiền cụ thể trước khi mở bán chính thức]. Nếu có sự cố thanh toán như chuyển nhầm số tiền hoặc đã trừ tiền nhưng chưa kích hoạt, hãy tạo ticket mục Thanh toán để được xử lý ngay.',
  },
];

function ReceiptSawtoothEdge({ fill }: { fill: string }) {
  return (
    <svg
      viewBox="0 0 360 12"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="w-full h-3 block"
    >
      <path
        d="M0 0 H360 V2 L351 12 L342 2 L333 12 L324 2 L315 12 L306 2 L297 12 L288 2 L279 12 L270 2 L261 12 L252 2 L243 12 L234 2 L225 12 L216 2 L207 12 L198 2 L189 12 L180 2 L171 12 L162 2 L153 12 L144 2 L135 12 L126 2 L117 12 L108 2 L99 12 L90 2 L81 12 L72 2 L63 12 L54 2 L45 12 L36 2 L27 12 L18 2 L9 12 L0 2 Z"
        fill={fill}
      />
    </svg>
  );
}

export function PricingContent({ isAuthenticated }: PricingContentProps) {
  const prefersReduced = useReducedMotion();
  const [cycle, setCycle] = useState<BillingCycle>('year');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const selectedPro = PRO_PLANS[cycle];
  const proCheckoutHref = isAuthenticated
    ? `/app/checkout?cycle=${cycle}`
    : `/sign-in?next=${encodeURIComponent(`/app/checkout?cycle=${cycle}`)}`;

  return (
    <div className="landing-container pt-28 sm:pt-32 pb-20 space-y-20">
      {/* Header & Công tắc Tháng/Năm */}
      <section className="text-center max-w-3xl mx-auto space-y-6">
        <p className="landing-eyebrow text-ledger">BẢNG GIÁ MINH BẠCH</p>
        <h1 className="landing-display text-ink">
          Trả tiền khi bạn thấy nó đáng.
        </h1>
        <p className="landing-lead text-muted max-w-[54ch] mx-auto">
          Bắt đầu miễn phí với 30 hoá đơn và 2 lượt đối chiếu trọn đời. Không hỏi thẻ,
          không tự động gia hạn.
        </p>

        {/* Công tắc Tháng / Năm với nền trượt spring 500/40 */}
        <div className="pt-2 flex flex-col items-center gap-2.5">
          <div
            role="radiogroup"
            aria-label="Chọn chu kỳ thanh toán"
            className="inline-flex items-center p-1 rounded-[10px] border border-line bg-surface shadow-[0_1px_2px_rgb(20_33_28/0.05)]"
          >
            {(['month', 'year'] as BillingCycle[]).map((opt) => {
              const active = cycle === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setCycle(opt)}
                  className={cn(
                    'relative h-10 px-5 rounded-[8px] text-[14px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-2',
                    active ? 'text-[#FFFDF8]' : 'text-muted hover:text-ink'
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="pricing-cycle-pill"
                      transition={
                        prefersReduced
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 500, damping: 40 }
                      }
                      className="absolute inset-0 rounded-[8px] bg-ink"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">
                    {opt === 'month' ? 'Theo tháng' : 'Theo năm'}
                  </span>
                  {opt === 'year' && (
                    <span
                      className={cn(
                        'relative z-10 font-mono text-[11px] px-1.5 py-0.5 rounded-[5px]',
                        active
                          ? 'bg-lime text-[#14211C] font-semibold'
                          : 'bg-ledger-soft text-ledger font-semibold'
                      )}
                    >
                      Tiết kiệm 158.000đ
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="text-[13px] text-muted">
            {cycle === 'year'
              ? '790.000đ/năm (tương đương ~65.800đ/tháng) — tiết kiệm 158.000đ so với trả từng tháng.'
              : '79.000đ/tháng — phù hợp dùng thử chuyên sâu trong mùa chốt sổ.'}
          </p>
        </div>
      </section>

      {/* Hai card dạng tờ hoá đơn răng cưa (Mobile: Pro lên trước; Desktop: Pro nhô cao 16px) */}
      <section aria-label="Các gói dịch vụ" className="max-w-4xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
          {/* Card Free (Mobile order-2, Desktop order-1) */}
          <motion.div
            initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: -22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              prefersReduced
                ? { duration: 0 }
                : { duration: 0.6, delay: 0.12, ease: LEDGER_EASE }
            }
            className="order-2 lg:order-1 drop-shadow-[0_12px_28px_rgb(20_33_28/0.07)]"
          >
            <div className="rounded-t-[12px] border border-b-0 border-line bg-surface p-7 sm:p-8 space-y-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
                    PHIẾU DÙNG THỬ
                  </p>
                  <h2 className="font-display text-[28px] font-semibold text-ink mt-1">
                    Gói Free
                  </h2>
                  <p className="text-[14px] text-muted mt-1">
                    Đủ để kiểm thử thực tế với bộ hoá đơn và file Excel của bạn.
                  </p>
                </div>
              </div>

              {/* Dòng quyền lợi kẻ chấm */}
              <ul className="space-y-3 pt-2 border-t border-dashed border-line">
                {FREE_ITEMS.map((item) => (
                  <li
                    key={item.label}
                    className="flex items-baseline justify-between gap-2 text-[14px]"
                  >
                    <span className="text-muted shrink-0">{item.label}</span>
                    <span
                      aria-hidden="true"
                      className="flex-1 border-b border-dotted border-line-strong mx-1"
                    />
                    <span className="font-medium text-ink text-right shrink-0">
                      {item.value}
                    </span>
                  </li>
                ))}
              </ul>

              {/* Tổng tiền font mono */}
              <div className="pt-4 border-t border-dashed border-line flex items-baseline justify-between gap-2">
                <span className="font-mono text-[12px] uppercase tracking-[0.08em] text-muted">
                  TỔNG CỘNG
                </span>
                <div className="text-right">
                  <span className="font-mono text-[34px] font-semibold text-ink tabular-nums">
                    0đ
                  </span>
                  <span className="block text-[12px] text-muted">
                    Miễn phí trọn đời theo hạn mức
                  </span>
                </div>
              </div>

              <Link
                href={isAuthenticated ? '/app' : '/sign-up'}
                className="w-full h-11 rounded-[8px] border border-line-strong bg-paper hover:border-ink text-ink text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>{isAuthenticated ? 'Vào ứng dụng' : 'Đăng ký miễn phí'}</span>
                <ArrowRight className="w-4 h-4" strokeWidth={2} />
              </Link>
            </div>
            <ReceiptSawtoothEdge fill="#FFFDF8" />
          </motion.div>

          {/* Card Pro: nền ink, con dấu "ĐỀ XUẤT", nhô cao 16px, mobile lên trước */}
          <motion.div
            initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: -26 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              prefersReduced
                ? { duration: 0 }
                : { duration: 0.6, delay: 0, ease: LEDGER_EASE }
            }
            className="order-1 lg:order-2 lg:-mt-4 drop-shadow-[0_24px_48px_rgb(20_33_28/0.22)]"
          >
            <div className="relative rounded-t-[12px] border border-b-0 border-white/15 bg-ink text-paper p-7 sm:p-8 space-y-6">
              {/* Con dấu ĐỀ XUẤT */}
              <div
                className="absolute right-6 top-6 rotate-[-6deg] rounded-[6px] border-2 border-lime px-2.5 py-1 font-mono text-[11px] font-bold tracking-[0.14em] text-lime uppercase"
                aria-label="Gói đề xuất"
              >
                ĐỀ XUẤT
              </div>

              <div className="pr-24">
                <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-lime/90">
                  SỔ CHỐT CUỐI THÁNG
                </p>
                <h2 className="font-display text-[28px] font-semibold text-[#FFFDF8] mt-1">
                  Gói Pro
                </h2>
                <p className="text-[14px] text-paper/75 mt-1">
                  Không giới hạn hoá đơn, đối chiếu mọi tháng và mở đủ công cụ rà soát.
                </p>
              </div>

              {/* Dòng quyền lợi kẻ chấm */}
              <ul className="space-y-3 pt-2 border-t border-dashed border-white/20">
                {PRO_ITEMS.map((item) => (
                  <li
                    key={item.label}
                    className="flex items-baseline justify-between gap-2 text-[14px]"
                  >
                    <span className="text-paper/80 shrink-0">{item.label}</span>
                    <span
                      aria-hidden="true"
                      className="flex-1 border-b border-dotted border-white/25 mx-1"
                    />
                    <span className="font-semibold text-[#FFFDF8] text-right shrink-0">
                      {item.value}
                    </span>
                  </li>
                ))}
              </ul>

              {/* Tổng tiền lăn số 450ms bằng font mono */}
              <div className="pt-4 border-t border-dashed border-white/20 flex items-baseline justify-between gap-2">
                <span className="font-mono text-[12px] uppercase tracking-[0.08em] text-paper/70">
                  TỔNG THANH TOÁN
                </span>
                <div className="text-right">
                  <div className="font-mono text-[34px] font-semibold text-[#FFFDF8] tabular-nums">
                    <RollingNumber
                      value={selectedPro.amount}
                      duration={0.45}
                      formatter={(v) => `${formatNumber(v)}đ`}
                    />
                  </div>
                  <span className="block text-[12px] text-lime">
                    {cycle === 'year'
                      ? 'Mỗi năm · Tiết kiệm 158.000đ'
                      : 'Mỗi tháng · Không tự gia hạn'}
                  </span>
                </div>
              </div>

              <Link
                href={proCheckoutHref}
                className="w-full h-11 rounded-[8px] bg-lime hover:bg-[#d5f784] text-[#14211C] text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>
                  {cycle === 'year'
                    ? 'Nâng cấp Pro Năm (790.000đ)'
                    : 'Nâng cấp Pro Tháng (79.000đ)'}
                </span>
                <ArrowRight className="w-4 h-4" strokeWidth={2.1} />
              </Link>
            </div>
            <ReceiptSawtoothEdge fill="#14211C" />
          </motion.div>
        </div>
      </section>

      {/* Bảng so sánh chi tiết đúng mục 2 */}
      <section aria-labelledby="compare-heading" className="max-w-4xl mx-auto space-y-6">
        <div className="text-center space-y-2">
          <p className="landing-eyebrow text-ledger">SO SÁNH CHI TIẾT</p>
          <h2 id="compare-heading" className="landing-h2 text-ink">
            Mọi quyền lợi của Free và Pro
          </h2>
        </div>

        <div className="rounded-[12px] border border-line bg-surface overflow-x-auto shadow-[0_1px_2px_rgb(20_33_28/0.05)]">
          <table className="w-full text-left border-collapse text-[14px] min-w-[540px]">
            <thead>
              <tr className="bg-paper border-b border-line">
                <th className="py-3.5 px-5 font-semibold text-ink">Quyền lợi</th>
                <th className="py-3.5 px-4 font-semibold text-muted w-[28%]">Free</th>
                <th className="py-3.5 px-5 font-semibold text-ledger w-[32%] bg-ledger-soft/45">
                  Pro
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.feature} className="hover:bg-paper/50 transition-colors">
                  <td className="py-3.5 px-5 font-medium text-ink">{row.feature}</td>
                  <td className="py-3.5 px-4 text-muted">
                    {row.free === 'Khoá' ? (
                      <span className="inline-flex items-center gap-1.5 text-muted/80">
                        <Lock className="w-3.5 h-3.5" strokeWidth={1.9} />
                        Khoá
                      </span>
                    ) : row.free === 'Có' ? (
                      <span className="inline-flex items-center gap-1.5 text-ink">
                        <Check className="w-4 h-4 text-ledger" strokeWidth={2.2} />
                        Có
                      </span>
                    ) : (
                      row.free
                    )}
                  </td>
                  <td
                    className={cn(
                      'py-3.5 px-5 bg-ledger-soft/20',
                      row.proHighlight ? 'font-semibold text-ledger' : 'text-ink'
                    )}
                  >
                    {row.pro === 'Có' ? (
                      <span className="inline-flex items-center gap-1.5 text-ledger font-semibold">
                        <Check className="w-4 h-4" strokeWidth={2.3} />
                        Có
                      </span>
                    ) : row.pro === '—' ? (
                      <Minus className="w-4 h-4 text-muted" />
                    ) : (
                      row.pro
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* FAQ Bảng giá */}
      <section aria-labelledby="pricing-faq-heading" className="max-w-3xl mx-auto space-y-6">
        <div className="text-center space-y-2">
          <p className="landing-eyebrow text-ledger">CÂU HỎI THƯỜNG GẶP</p>
          <h2 id="pricing-faq-heading" className="landing-h2 text-ink">
            Rõ ràng trước khi thanh toán
          </h2>
        </div>

        <div className="rounded-[12px] border border-line bg-surface divide-y divide-line overflow-hidden">
          {PRICING_FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left text-[15px] font-semibold text-ink hover:bg-paper/60 transition-colors cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={cn(
                      'w-4 h-4 text-muted shrink-0 transition-transform duration-200',
                      isOpen && 'rotate-180 text-ledger'
                    )}
                    strokeWidth={2}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-[14px] leading-[1.7] text-muted">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
