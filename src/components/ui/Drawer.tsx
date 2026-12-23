'use client';

import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  widthClass?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  widthClass = 'max-w-lg',
  children,
  footer,
}: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0F1C2E]/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="flex-1" onClick={onClose} aria-hidden="true" />
      <div
        className={cn(
          'w-full bg-white border-l border-[#DDD6C7] shadow-[-12px_0_36px_rgba(15,28,46,0.18)] h-full flex flex-col',
          widthClass
        )}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#ECE8DF] shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[#101828] tracking-tight">{title}</h3>
            {subtitle && <p className="text-xs text-[#667085] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng ngăn kéo"
            className="p-1.5 rounded-lg text-[#667085] hover:text-[#101828] hover:bg-[#F5F3EE] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.85} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>

        {footer && (
          <div className="flex items-center justify-end gap-2.5 px-6 py-3.5 border-t border-[#ECE8DF] bg-[#FAF9F5] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
