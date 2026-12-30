'use client';

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { FileX2, GlobeLock, KeyRound, ShieldCheck } from 'lucide-react';

const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const SECURITY_CARDS = [
  {
    id: 'https',
    title: 'Kết nối được mã hoá an toàn',
    description:
      'Mọi thông tin truyền giữa máy tính của bạn với InvoCheck và cổng thanh toán đều được mã hoá qua kết nối bảo mật HTTPS, tránh bị nghe lén trên đường truyền.',
    Icon: GlobeLock,
  },
  {
    id: 'rls',
    title: 'Dữ liệu tách biệt theo từng tài khoản',
    description:
      'Dữ liệu của ai chỉ tài khoản đó mới xem và chỉnh sửa được. Tài khoản khác không thể truy cập vào hoá đơn hay lịch sử đối chiếu của bạn, và người quản trị cũng không xem được nội dung hoá đơn.',
    Icon: ShieldCheck,
  },
  {
    id: 'hashing',
    title: 'Không lưu mật khẩu gốc',
    description:
      'Mật khẩu đăng nhập và mã xác minh 6 số đều được mã hoá bảo mật ngay khi lưu. Không một ai — kể cả quản trị viên hệ thống — có thể xem lại mật khẩu của bạn.',
    Icon: KeyRound,
  },
  {
    id: 'minimal-storage',
    title: 'Không lưu file PDF và cả file Excel',
    description:
      'File PDF hoá đơn được đọc ngay trên trình duyệt của bạn chứ không gửi lên máy chủ; hệ thống chỉ lưu các thông tin chính (số hoá đơn, ký hiệu, ngày, người mua, số tiền). Khi đối chiếu, hệ thống chỉ lưu phần kết quả, không lưu toàn bộ bảng Excel của kế toán.',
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
