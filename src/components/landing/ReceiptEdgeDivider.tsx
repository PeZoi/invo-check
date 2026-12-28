import { useId } from 'react';
import { cn } from '@/lib/utils/cn';

interface ReceiptEdgeDividerProps {
  /** Màu nền phía trên đường cắt */
  topColor: 'paper' | 'ink';
  /** Màu nền phía dưới đường cắt */
  bottomColor: 'paper' | 'ink';
  className?: string;
}

const COLOR_HEX: Record<'paper' | 'ink', string> = {
  paper: '#F6F4EE',
  ink: '#14211C',
};

/**
 * Đường cắt răng cưa mô phỏng mép xé hoá đơn in nhiệt giữa các section nền sáng và nền tối.
 */
export function ReceiptEdgeDivider({
  topColor,
  bottomColor,
  className,
}: ReceiptEdgeDividerProps) {
  const uniqueId = useId();
  const topHex = COLOR_HEX[topColor];
  const bottomHex = COLOR_HEX[bottomColor];
  const patternId = `receipt-teeth-${topColor}-${bottomColor}-${uniqueId.replace(/:/g, '')}`;

  return (
    <div
      aria-hidden="true"
      className={cn('relative w-full overflow-hidden leading-none select-none', className)}
      style={{ backgroundColor: topHex }}
    >
      <svg
        width="100%"
        height="12"
        preserveAspectRatio="none"
        className="block h-[12px] w-full"
      >
        <defs>
          <pattern
            id={patternId}
            width="20"
            height="12"
            patternUnits="userSpaceOnUse"
          >
            <polygon points="0,12 10,1 20,12" fill={bottomHex} />
          </pattern>
        </defs>
        <rect width="100%" height="12" fill={`url(#${patternId})`} />
      </svg>
    </div>
  );
}
