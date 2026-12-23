'use client';

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { normalizeVietnamese } from '@/lib/utils/format';

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  label?: string;
  hint?: string;
  error?: string;
  placeholder?: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
  leadingIcon?: React.ReactNode;
  searchable?: boolean;
  searchPlaceholder?: string;
  align?: 'left' | 'right';
  minMenuWidth?: number;
  className?: string;
  triggerClassName?: string;
  ariaLabel?: string;
}

interface MenuPosition {
  top: number;
  left: number;
  width: number;
  openUpward: boolean;
}

export function Select({
  value,
  onChange,
  options,
  label,
  hint,
  error,
  placeholder = 'Chọn một mục...',
  disabled = false,
  size = 'md',
  leadingIcon,
  searchable,
  searchPlaceholder = 'Tìm kiếm...',
  align = 'left',
  minMenuWidth,
  className,
  triggerClassName,
  ariaLabel,
}: SelectProps) {
  const generatedId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null);

  const shouldShowSearch = searchable ?? options.length > 8;

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) || null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = normalizeVietnamese(searchQuery);
    if (!q) return options;
    return options.filter((opt) =>
      normalizeVietnamese(`${opt.label} ${opt.description || ''}`).includes(q)
    );
  }, [options, searchQuery]);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const estimatedMenuHeight = Math.min(280, filteredOptions.length * 36 + (shouldShowSearch ? 52 : 16));
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < estimatedMenuHeight + 16 && rect.top > estimatedMenuHeight;

    const width = Math.max(rect.width, minMenuWidth || 0);
    let left = align === 'right' ? rect.right - width : rect.left;
    // Giữ menu không bị tràn mép phải hoặc mép trái viewport
    if (left + width > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - width - 12);
    }
    if (left < 12) left = 12;

    setMenuPos({
      top: openUpward ? rect.top - 6 : rect.bottom + 6,
      left,
      width,
      openUpward,
    });
  }, [align, filteredOptions.length, minMenuWidth, shouldShowSearch]);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const currentIdx = filteredOptions.findIndex((o) => o.value === value && !o.disabled);
    setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0);

    if (shouldShowSearch) {
      const t = setTimeout(() => searchInputRef.current?.focus(), 20);
      return () => clearTimeout(t);
    }
  }, [open, updatePosition, shouldShowSearch]); // eslint-disable-line react-hooks/exhaustive-deps

  // Đóng khi click ra ngoài, resize hoặc scroll bên ngoài dropdown
  useEffect(() => {
    if (!open) return;

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const handleWindowResize = () => updatePosition();
    const handleScroll = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      updatePosition();
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('resize', handleWindowResize);
    window.addEventListener('scroll', handleScroll, true);

    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('resize', handleWindowResize);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [open, updatePosition]);

  const handleSelectOption = (opt: SelectOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
    setSearchQuery('');
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;

    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      setSearchQuery('');
      triggerRef.current?.focus();
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => {
        if (filteredOptions.length === 0) return -1;
        return (prev + 1) % filteredOptions.length;
      });
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => {
        if (filteredOptions.length === 0) return -1;
        return (prev - 1 + filteredOptions.length) % filteredOptions.length;
      });
      return;
    }

    if (e.key === 'Enter' && highlightedIndex >= 0 && filteredOptions[highlightedIndex]) {
      e.preventDefault();
      handleSelectOption(filteredOptions[highlightedIndex]);
    }
  };

  return (
    <div className={cn('w-full', className)}>
      {label && (
        <label
          htmlFor={generatedId}
          className="block text-xs font-medium text-slate-700 mb-1"
        >
          {label}
        </label>
      )}

      <button
        ref={triggerRef}
        id={generatedId}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel || label}
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => {
            if (prev) setSearchQuery('');
            return !prev;
          });
        }}
        onKeyDown={handleKeyDown}
        className={cn(
          'w-full inline-flex items-center justify-between gap-2 rounded-lg border bg-white text-left transition-all cursor-pointer select-none focus:outline-none shadow-[0_1px_2px_rgba(16,24,40,0.03)]',
          size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-9 px-3 text-[13px]',
          open
            ? 'border-[#102A43] ring-2 ring-[#102A43]/15'
            : error
              ? 'border-red-400 hover:border-red-500'
              : 'border-[#D3CCBE] hover:border-[#B8B09E] hover:bg-[#FAF9F5]',
          disabled && 'bg-[#FAF9F5] text-slate-400 cursor-not-allowed hover:border-[#D3CCBE] hover:bg-[#FAF9F5]',
          triggerClassName
        )}
      >
        <span className="flex items-center gap-2 min-w-0 flex-1">
          {leadingIcon && (
            <span className="text-slate-500 shrink-0 flex items-center" aria-hidden="true">
              {leadingIcon}
            </span>
          )}
          <span
            className={cn(
              'truncate font-medium',
              selectedOption ? 'text-slate-900' : 'text-slate-400 font-normal'
            )}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>

        <ChevronDown
          className={cn(
            'w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform duration-150',
            open && 'rotate-180 text-[#0F3D5E]'
          )}
          strokeWidth={2}
          aria-hidden="true"
        />
      </button>

      {error ? (
        <p className="mt-1 text-xs text-red-600">{error}</p>
      ) : hint ? (
        <p className="mt-1 text-xs text-slate-500">{hint}</p>
      ) : null}

      {open &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            onKeyDown={handleKeyDown}
            style={{
              position: 'fixed',
              top: menuPos.openUpward ? undefined : menuPos.top,
              bottom: menuPos.openUpward ? window.innerHeight - menuPos.top : undefined,
              left: menuPos.left,
              width: menuPos.width,
            }}
            className="z-[70] rounded-xl border border-[#D3CCBE] bg-white shadow-[0_12px_32px_-6px_rgba(15,28,46,0.16)] overflow-hidden"
          >
            {shouldShowSearch && (
              <div className="p-2 border-b border-[#ECE8DF] bg-[#FAF9F5]">
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-[#667085] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    strokeWidth={1.75}
                  />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setHighlightedIndex(0);
                    }}
                    placeholder={searchPlaceholder}
                    className="w-full h-7 pl-8 pr-2.5 rounded-md border border-[#D3CCBE] bg-white text-xs text-[#101828] placeholder:text-[#98A2B3] focus:outline-none focus:border-[#102A43]"
                  />
                </div>
              </div>
            )}

            <div className="max-h-64 overflow-y-auto p-1">
              {filteredOptions.length === 0 ? (
                <div className="py-5 px-3 text-center text-xs text-[#667085]">
                  Không tìm thấy mục phù hợp
                </div>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlightedIndex;

                  return (
                    <button
                      key={`${opt.value}-${idx}`}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => handleSelectOption(opt)}
                      className={cn(
                        'w-full flex items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer',
                        size === 'sm' ? 'text-xs' : 'text-[13px]',
                        isSelected
                          ? 'bg-[#EEF3F7] text-[#102A43] font-semibold'
                          : isHighlighted
                            ? 'bg-[#F5F3EE] text-[#101828]'
                            : 'text-[#344054] hover:bg-[#F5F3EE]',
                        opt.disabled && 'opacity-45 cursor-not-allowed hover:bg-transparent'
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate leading-snug">{opt.label}</div>
                        {opt.description && (
                          <div className="text-[11px] font-normal text-[#667085] truncate mt-0.5">
                            {opt.description}
                          </div>
                        )}
                      </div>
                      {isSelected && (
                        <Check
                          className="w-3.5 h-3.5 text-[#B45309] shrink-0"
                          strokeWidth={2.25}
                        />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
