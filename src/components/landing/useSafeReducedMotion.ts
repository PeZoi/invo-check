'use client';

import { useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';

/**
 * Wrapper an toàn với SSR/Hydration của Next.js:
 * luôn trả về false ở lần render đầu (khớp với HTML từ server), sau đó cập nhật ngay khi mount
 * để tránh cảnh báo hydration mismatch khi người dùng bật prefers-reduced-motion: reduce.
 */
export function useSafeReducedMotion(): boolean {
  const prefersReduced = useReducedMotion();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return mounted && Boolean(prefersReduced);
}
