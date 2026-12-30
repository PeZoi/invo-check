import React from 'react';
import Link from 'next/link';
import { ArrowRight, Info, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { TopAnnouncementConfig } from '@/lib/config/types';
import { cn } from '@/lib/utils/cn';

export function TopAnnouncementBanner({
  announcement,
}: {
  announcement: TopAnnouncementConfig;
}) {
  if (!announcement.enabled || !announcement.text.trim()) return null;

  const isExternal = /^https?:\/\//i.test(announcement.href);
  const toneClass =
    announcement.tone === 'warning'
      ? 'bg-amber-soft border-amber-border text-amber'
      : announcement.tone === 'success'
        ? 'bg-ledger-soft border-ledger-border text-ledger'
        : 'bg-sidebar-bg border-white/10 text-sidebar-fg';

  const Icon =
    announcement.tone === 'warning'
      ? AlertTriangle
      : announcement.tone === 'success'
        ? CheckCircle2
        : Info;

  return (
    <div
      role="status"
      className={cn(
        'w-full border-b px-4 py-2 text-[13px] font-medium flex flex-wrap items-center justify-center gap-2 text-center',
        toneClass
      )}
    >
      <Icon className="w-4 h-4 shrink-0" strokeWidth={2} aria-hidden="true" />
      <span>{announcement.text}</span>
      {announcement.href.trim() &&
        (isExternal ? (
          <a
            href={announcement.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 underline font-semibold"
          >
            <span>Xem thêm</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        ) : (
          <Link
            href={announcement.href}
            className="inline-flex items-center gap-1 underline font-semibold"
          >
            <span>Xem thêm</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        ))}
    </div>
  );
}
