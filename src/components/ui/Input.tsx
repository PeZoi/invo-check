import React from 'react';
import { cn } from '@/lib/utils/cn';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, hint, error, className, id, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id || generatedId;
    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-[13px] font-medium text-ink mb-1.5"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          className={cn(
            'w-full h-11 sm:h-10 rounded-[8px] border bg-surface px-3 text-[14px] text-ink placeholder:text-muted/65 transition-colors focus:outline-none focus:border-ledger focus:ring-2 focus:ring-ledger/15 disabled:bg-paper disabled:text-muted',
            error
              ? 'border-stamp focus:border-stamp focus:ring-stamp/15'
              : 'border-line-strong hover:border-ink/40',
            className
          )}
          {...props}
        />
        {error ? (
          <p className="mt-1 text-[13px] text-stamp">{error}</p>
        ) : hint ? (
          <p className="mt-1 text-[13px] text-muted">{hint}</p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = 'Input';
