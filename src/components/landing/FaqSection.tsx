'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { FAQ_CONTENT, LEDGER_EASE } from '@/lib/landing-content';
import { formatLimitLabel, type PublicRuntimeConfig } from '@/lib/config/types';
import { RevealOnScroll } from '@/components/landing/RevealOnScroll';
import { useSafeReducedMotion } from '@/components/landing/useSafeReducedMotion';
import { cn } from '@/lib/utils/cn';

export function FaqSection({
  runtimeConfig,
  publishedItems,
}: {
  runtimeConfig?: PublicRuntimeConfig;
  publishedItems?: Array<{ question: string; answer: string }>;
}) {
  const baseItems =
    publishedItems && publishedItems.length > 0
      ? publishedItems.map((it, i) => ({
          id: `cms-faq-${i}`,
          question: it.question,
          answer: it.answer,
        }))
      : FAQ_CONTENT.items;

  const [openId, setOpenId] = useState<string | null>(baseItems[0]?.id ?? null);
  const shouldReduceMotion = useSafeReducedMotion();

  const items = baseItems.map((item) => {
    if (item.id === 'free-limits' && runtimeConfig) {
      const invText = formatLimitLabel(runtimeConfig.plans.free.invoiceLimit, 'hoá đơn');
      const recText = formatLimitLabel(runtimeConfig.plans.free.reconcileLimit, 'lượt đối chiếu');
      return {
        ...item,
        question: `Gói Free giới hạn ${invText} và ${recText} được tính ra sao?`,
      };
    }
    return item;
  });

  const handleToggle = (id: string) => {
    setOpenId((prev) => (prev === id ? null : id));
  };

  return (
    <section
      id="cau-hoi"
      aria-labelledby="faq-heading"
      className="landing-section-space scroll-mt-16 border-b border-line bg-paper md:scroll-mt-[72px]"
    >
      <div className="landing-container">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Cột trái tiêu đề */}
          <RevealOnScroll className="lg:col-span-5">
            <div className="inline-flex items-center gap-2.5">
              <span aria-hidden="true" className="h-[2px] w-6 bg-ledger" />
              <p className="landing-eyebrow text-ledger">
                {FAQ_CONTENT.eyebrow}
              </p>
            </div>
            <h2 id="faq-heading" className="landing-h2 mt-4 text-ink">
              {FAQ_CONTENT.title}
            </h2>
          </RevealOnScroll>

          {/* Cột phải Accordion (mở 1 mục mỗi lần, icon + xoay 45°) */}
          <div className="lg:col-span-7">
            <div className="divide-y divide-line border-y border-line">
              {items.map((item, idx) => {
                const isOpen = openId === item.id;
                const triggerId = `faq-trigger-${item.id}`;
                const panelId = `faq-panel-${item.id}`;

                return (
                  <div key={item.id} className="py-1">
                    <h3>
                      <button
                        id={triggerId}
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => handleToggle(item.id)}
                        className="flex min-h-[64px] w-full items-center justify-between gap-4 py-4 text-left transition-colors duration-150 hover:text-ledger cursor-pointer"
                      >
                        <span className="flex items-baseline gap-4">
                          <span className="font-landing-mono text-xs text-muted tabular-nums">
                            0{idx + 1}
                          </span>
                          <span className="font-display text-xl font-semibold tracking-[-0.01em] text-ink sm:text-[22px]">
                            {item.question}
                          </span>
                        </span>

                        <span
                          aria-hidden="true"
                          className={cn(
                            'flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink transition-transform duration-200',
                            isOpen ? 'rotate-45 border-ledger text-ledger' : 'rotate-0'
                          )}
                        >
                          <Plus className="h-4.5 w-4.5" strokeWidth={2} />
                        </span>
                      </button>
                    </h3>

                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          id={panelId}
                          role="region"
                          aria-labelledby={triggerId}
                          initial={
                            shouldReduceMotion
                              ? { opacity: 1, y: 0 }
                              : { opacity: 0, y: -6 }
                          }
                          animate={{ opacity: 1, y: 0 }}
                          exit={
                            shouldReduceMotion
                              ? { opacity: 0 }
                              : { opacity: 0, y: -6 }
                          }
                          transition={{ duration: 0.22, ease: LEDGER_EASE }}
                          className="pb-5 pl-9 pr-4 sm:pr-12"
                        >
                          <p className="landing-body text-muted">{item.answer}</p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
