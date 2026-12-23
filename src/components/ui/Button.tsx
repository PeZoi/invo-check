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
    'bg-[#102A43] text-white border border-[#102A43] shadow-[0_1px_2px_rgba(16,42,67,0.18)] hover:bg-[#0A1D30] hover:border-[#0A1D30] active:scale-[0.99] disabled:bg-slate-300 disabled:border-slate-300 disabled:text-slate-500 disabled:shadow-none',
  accent:
    'bg-[#B45309] text-white border border-[#B45309] shadow-[0_1px_2px_rgba(180,83,9,0.2)] hover:bg-[#92400E] hover:border-[#92400E] active:scale-[0.99] disabled:bg-amber-200 disabled:border-amber-200 disabled:text-amber-500 disabled:shadow-none',
  secondary:
    'bg-white text-[#101828] border border-[#D3CCBE] shadow-[0_1px_2px_rgba(16,24,40,0.03)] hover:bg-[#FAF9F5] hover:border-[#B8B09E] active:scale-[0.99] disabled:bg-[#FAF9F5] disabled:text-slate-400',
  ghost:
    'bg-transparent text-[#475467] border border-transparent hover:bg-[#EDEAE2] hover:text-[#101828] disabled:text-slate-400',
  danger:
    'bg-[#B91C1C] text-white border border-[#B91C1C] shadow-[0_1px_2px_rgba(185,28,28,0.18)] hover:bg-[#991B1B] hover:border-[#991B1B] active:scale-[0.99] disabled:bg-red-200 disabled:border-red-200',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-9 px-3.5 text-[13px] gap-2',
  lg: 'h-10 px-4.5 text-sm gap-2',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'secondary', size = 'md', type = 'button', ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          'inline-flex items-center justify-center rounded-lg font-medium transition-all duration-150 cursor-pointer whitespace-nowrap select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102A43] disabled:cursor-not-allowed',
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
