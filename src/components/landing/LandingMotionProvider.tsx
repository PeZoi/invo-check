'use client';

import type { ReactNode } from 'react';
import { MotionConfig } from 'motion/react';
import { LEDGER_EASE } from '@/lib/landing-content';

interface LandingMotionProviderProps {
  children: ReactNode;
}

export function LandingMotionProvider({ children }: LandingMotionProviderProps) {
  return (
    <MotionConfig reducedMotion="user" transition={{ ease: LEDGER_EASE }}>
      {children}
    </MotionConfig>
  );
}
