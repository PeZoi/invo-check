import { AlertTriangle, CheckCircle2, FileX2, UserRoundX } from 'lucide-react';
import type { ReconciliationStatus } from '@/lib/landing-content';
import { cn } from '@/lib/utils/cn';

interface StatusBadgeProps {
  status: ReconciliationStatus;
  label: string;
  compact?: boolean;
  className?: string;
}

const STATUS_STYLES: Record<
  ReconciliationStatus,
  {
    wrapper: string;
    Icon: typeof CheckCircle2;
  }
> = {
  matched: {
    wrapper: 'bg-ledger-soft text-ledger border-ledger/20',
    Icon: CheckCircle2,
  },
  amount_mismatch: {
    wrapper: 'bg-amber-soft text-amber border-amber/25',
    Icon: AlertTriangle,
  },
  wrong_owner: {
    wrapper: 'bg-amber-soft text-amber border-amber/25',
    Icon: UserRoundX,
  },
  missing: {
    wrapper: 'bg-[#FBEAE7] text-stamp border-stamp/25',
    Icon: FileX2,
  },
};

export function StatusBadge({
  status,
  label,
  compact = false,
  className,
}: StatusBadgeProps) {
  const { wrapper, Icon } = STATUS_STYLES[status];

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[6px] border font-landing-mono font-medium whitespace-nowrap tabular-nums',
        compact ? 'px-2 py-1 text-[11px] leading-none' : 'px-2.5 py-1 text-xs leading-none',
        wrapper,
        className
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
