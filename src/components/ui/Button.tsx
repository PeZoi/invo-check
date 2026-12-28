import React from 'react';
import { cn } from '@/lib/utils/cn';

type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-ledger-solid text-[#FFFDF8] border border-ledger-solid shadow-[0_1px_2px_rgb(20_33_28/0.12)] hover:bg-ledger-hover hover:border-ledger-hover active:scale-[0.99] disabled:bg-line disabled:border-line disabled:text-muted disabled:shadow-none',
  accent:
    'bg-sidebar-bg text-sidebar-fg border border-sidebar-bg shadow-[0_1px_2px_rgb(20_33_28/0.14)] hover:opacity-90 active:scale-[0.99] disabled:bg-line disabled:border-line disabled:text-muted disabled:shadow-none',
  secondary:
    'bg-surface text-ink border border-line-strong shadow-[0_1px_2px_rgb(20_33_28/0.04)] hover:bg-paper hover:border-ink/40 active:scale-[0.99] disabled:bg-paper disabled:text-muted/60',
  ghost:
    'bg-transparent text-muted border border-transparent hover:bg-surface-subtle hover:text-ink disabled:text-muted/50',
  danger:
    'bg-stamp-solid text-[#FFFDF8] border border-stamp-solid shadow-[0_1px_2px_rgb(181_52_31/0.18)] hover:bg-stamp-hover hover:border-stamp-hover active:scale-[0.99] disabled:bg-stamp-soft disabled:border-stamp-border disabled:text-stamp/50',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-9 sm:h-8 px-3 text-[13px] gap-1.5',
  md: 'h-11 sm:h-10 px-4 text-[14px] gap-2',
  lg: 'h-11 px-5 text-[14px] gap-2',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'secondary', size = 'md', type = 'button', ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          'inline-flex items-center justify-center rounded-[8px] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ledger disabled:cursor-not-allowed',
          variantClasses[variant],
          sizeClasses[size],
          className
        )}
        {...props}
      />
    );
  }
);

Button.displayName = 'Button';
