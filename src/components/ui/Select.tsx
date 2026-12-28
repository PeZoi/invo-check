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
  const listboxId = `${generatedId}-listbox`;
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
          className="block text-[13px] font-medium text-ink mb-1.5"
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
        aria-controls={listboxId}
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
          'w-full inline-flex items-center justify-between gap-2 rounded-[8px] border bg-surface text-left transition-colors cursor-pointer select-none focus:outline-none shadow-[0_1px_2px_rgb(20_33_28/0.03)]',
          size === 'sm' ? 'h-9 sm:h-8 px-2.5 text-[13px]' : 'h-11 sm:h-10 px-3 text-[14px]',
          open
            ? 'border-ledger ring-2 ring-ledger/15'
            : error
              ? 'border-stamp hover:border-stamp'
              : 'border-line-strong hover:border-ink/40 hover:bg-paper',
          disabled && 'bg-paper text-muted/60 cursor-not-allowed hover:border-line-strong hover:bg-paper',
          triggerClassName
        )}
      >
        <span className="flex items-center gap-2 min-w-0 flex-1">
          {leadingIcon && (
            <span className="text-muted shrink-0 flex items-center" aria-hidden="true">
              {leadingIcon}
            </span>
          )}
          <span
            className={cn(
              'truncate font-medium',
              selectedOption ? 'text-ink' : 'text-muted/70 font-normal'
            )}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>

        <ChevronDown
          className={cn(
            'w-4 h-4 text-muted shrink-0 transition-transform duration-150',
            open && 'rotate-180 text-ledger'
          )}
          strokeWidth={2}
          aria-hidden="true"
        />
      </button>

      {error ? (
        <p className="mt-1 text-[13px] text-stamp">{error}</p>
      ) : hint ? (
        <p className="mt-1 text-[13px] text-muted">{hint}</p>
      ) : null}

      {open &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            onKeyDown={handleKeyDown}
            style={{
              position: 'fixed',
              top: menuPos.openUpward ? undefined : menuPos.top,
              bottom: menuPos.openUpward ? window.innerHeight - menuPos.top : undefined,
              left: menuPos.left,
              width: menuPos.width,
            }}
            className="z-[70] rounded-[12px] border border-line-strong bg-surface shadow-[0_12px_32px_-8px_rgb(20_33_28/0.18)] overflow-hidden"
          >
            {shouldShowSearch && (
              <div className="p-2 border-b border-line bg-paper">
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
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
                    className="w-full h-8 pl-8 pr-2.5 rounded-[8px] border border-line-strong bg-surface text-[13px] text-ink placeholder:text-muted/65 focus:outline-none focus:border-ledger"
                  />
                </div>
              </div>
            )}

            <div className="max-h-64 overflow-y-auto p-1">
              {filteredOptions.length === 0 ? (
                <div className="py-5 px-3 text-center text-[13px] text-muted">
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
                        'w-full flex items-center justify-between gap-2.5 rounded-[8px] px-2.5 py-2 text-left transition-colors cursor-pointer',
                        size === 'sm' ? 'text-[13px]' : 'text-[14px]',
                        isSelected
                          ? 'bg-ledger-soft text-ledger font-semibold'
                          : isHighlighted
                            ? 'bg-paper text-ink'
                            : 'text-ink hover:bg-paper',
                        opt.disabled && 'opacity-45 cursor-not-allowed hover:bg-transparent'
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate leading-snug">{opt.label}</div>
                        {opt.description && (
                          <div className="text-[12px] font-normal text-muted truncate mt-0.5">
                            {opt.description}
                          </div>
                        )}
                      </div>
                      {isSelected && (
                        <Check
                          className="w-4 h-4 text-ledger shrink-0"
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
