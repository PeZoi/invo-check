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
            className="block text-xs font-medium text-[#344054] mb-1.5"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          className={cn(
            'w-full h-9 rounded-lg border bg-white px-3 text-sm text-[#101828] placeholder:text-[#98A2B3] transition-all focus:outline-none focus:border-[#102A43] focus:ring-2 focus:ring-[#102A43]/12 disabled:bg-[#FAF9F5] disabled:text-[#667085]',
            error ? 'border-red-400 focus:border-red-600 focus:ring-red-600/15' : 'border-[#D3CCBE] hover:border-[#B8B09E]',
            className
          )}
          {...props}
        />
        {error ? (
          <p className="mt-1 text-xs text-red-700">{error}</p>
        ) : hint ? (
          <p className="mt-1 text-xs text-[#667085]">{hint}</p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = 'Input';
