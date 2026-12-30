'use client';

import React, { useEffect, useRef, useState } from 'react';
import { animate, useReducedMotion } from 'motion/react';

interface RollingNumberProps {
  value: number;
  formatter: (n: number) => string;
  duration?: number;
  className?: string;
}

const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Hiển thị số tiền / số đếm lăn mượt kiểu công-tơ (600ms) khi giá trị thay đổi.
 * Khi bật prefers-reduced-motion: hiện ngay giá trị cuối.
 */
export function RollingNumber({
  value,
  formatter,
  duration = 0.6,
  className,
}: RollingNumberProps) {
  const prefersReduced = useReducedMotion();
  const currentValueRef = useRef<number>(value);
  const [displayValue, setDisplayValue] = useState<number>(value);

  useEffect(() => {
    const from = currentValueRef.current;

    if (prefersReduced || from === value) {
      currentValueRef.current = value;
      setDisplayValue(value);
      return;
    }

    const controls = animate(from, value, {
      duration,
      ease: LEDGER_EASE,
      onUpdate: (latest) => {
        const rounded = Math.round(latest);
        currentValueRef.current = rounded;
        setDisplayValue(rounded);
      },
      onComplete: () => {
        currentValueRef.current = value;
        setDisplayValue(value);
      },
    });

    return () => {
      controls.stop();
    };
  }, [value, duration, prefersReduced]);

  return <span className={className}>{formatter(displayValue)}</span>;
}
