'use client';

import { useEffect, type ReactNode } from 'react';
import { MotionConfig } from 'motion/react';
import { LEDGER_EASE } from '@/lib/landing-content';
import { markVisited } from '@/lib/storage/adapter';

interface LandingMotionProviderProps {
  children: ReactNode;
}

export function LandingMotionProvider({ children }: LandingMotionProviderProps) {
  useEffect(() => {
    markVisited();
  }, []);

  return (
    <MotionConfig reducedMotion="user" transition={{ ease: LEDGER_EASE }}>
      {children}
    </MotionConfig>
  );
}
