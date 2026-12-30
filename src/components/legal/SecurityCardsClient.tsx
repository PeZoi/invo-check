'use client';

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { FileX2, GlobeLock, KeyRound, ShieldCheck } from 'lucide-react';

const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const SECURITY_CARDS = [
  {
    id: 'https',
    title: 'Kết nối HTTPS giữa trình duyệt và máy chủ',
    description:
      'Mọi lưu lượng trao đổi giữa trình duyệt của bạn với ứng dụng, cơ sở dữ liệu và cổng thanh toán đều truyền qua giao thức HTTPS có mã hoá đường truyền TLS.',
    Icon: GlobeLock,
  },
  {
    id: 'rls',
    title: 'Tách dữ liệu theo tài khoản bằng Row Level Security',
    description:
      'Toàn bộ 15 bảng dữ liệu trong PostgreSQL bật Row Level Security (RLS) và xác thực phiên bằng getClaims() ở máy chủ. Tài khoản A không thể đọc hay sửa dữ liệu của tài khoản B kể cả khi gọi API trực tiếp.',
    Icon: ShieldCheck,
  },
  {
    id: 'hashing',
    title: 'Mật khẩu được băm, không lưu dạng đọc được',
    description:
      'Mật khẩu tài khoản và mã xác minh 6 số đều được băm mật mã một chiều. Không ai, kể cả quản trị viên, xem lại được mật khẩu gốc của bạn.',
    Icon: KeyRound,
  },
  {
    id: 'minimal-storage',
    title: 'Không lưu file PDF và cả sheet Excel',
    description:
      'File PDF hoá đơn được đọc và bóc tách ngay trên trình duyệt của bạn; máy chủ chỉ lưu các trường cần thiết (số hoá đơn, ký hiệu, ngày, người mua, số tiền). Khi đối chiếu, máy chủ chỉ lưu các dòng kết quả, không lưu toàn bộ sheet Excel của kế toán.',
    Icon: FileX2,
  },
];

/**
 * 4 thẻ bảo mật chỉ công bố các biện pháp đã triển khai & kiểm thử thật (mục 17).
 * Animation: hiện khi cuộn 500ms, stagger 80ms, ổ khoá đóng một lần.
 */
export function SecurityCardsClient() {
  const prefersReduced = useReducedMotion();

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {SECURITY_CARDS.map((card, idx) => {
        const Icon = card.Icon;
        return (
          <motion.section
            key={card.id}
            id={card.id}
            initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={
              prefersReduced
                ? { duration: 0 }
                : { duration: 0.5, delay: idx * 0.08, ease: LEDGER_EASE }
            }
            className="rounded-[12px] border border-line bg-surface p-5 space-y-3 shadow-[0_1px_2px_rgb(20_33_28/0.04)]"
          >
            <div className="flex items-center justify-between">
              <motion.div
                initial={prefersReduced ? { scale: 1 } : { scale: 1.15 }}
                whileInView={{ scale: 1 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={
                  prefersReduced
                    ? { duration: 0 }
                    : { delay: idx * 0.08 + 0.15, duration: 0.3, ease: LEDGER_EASE }
                }
                className="w-10 h-10 rounded-[10px] border border-ledger-border bg-ledger-soft text-ledger flex items-center justify-center"
              >
                <Icon className="w-5 h-5" strokeWidth={1.9} />
              </motion.div>
              <span className="font-mono text-[12px] text-muted">0{idx + 1}</span>
            </div>
            <h2 className="text-[17px] font-semibold text-ink leading-snug">
              {card.title}
            </h2>
            <p className="text-[14px] leading-[1.65] text-muted">{card.description}</p>
          </motion.section>
        );
      })}
    </div>
  );
}
