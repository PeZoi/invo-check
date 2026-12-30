'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, useReducedMotion } from 'motion/react';
import { AlertCircle, ArrowRight, Eye, EyeOff, Loader2 } from 'lucide-react';
import { signInAction } from '@/lib/auth/actions';
import { TurnstileWidget } from './TurnstileWidget';

const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface SignInFormProps {
  nextPath: string;
}

export function SignInForm({ nextPath }: SignInFormProps) {
  const router = useRouter();
  const prefersReduced = useReducedMotion();
  const [isPending, startTransition] = useTransition();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);

  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [exiting, setExiting] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!username.trim() || !password) {
      setError('Vui lòng nhập đầy đủ username và mật khẩu.');
      setShakeKey((k) => k + 1);
      return;
    }

    startTransition(async () => {
      const res = await signInAction({
        username,
        password,
        next: nextPath,
        turnstileToken,
      });

      if (!res.ok) {
        setError(res.error);
        setShakeKey((k) => k + 1);
        setTurnstileReset((n) => n + 1);
        return;
      }

      // Chuyển cảnh 250ms vào ứng dụng (mục 9)
      setExiting(true);
      const delay = prefersReduced ? 0 : 250;
      setTimeout(() => {
        router.push(res.redirectTo);
        router.refresh();
      }, delay);
    });
  };

  return (
    <motion.div
      animate={
        exiting && !prefersReduced
          ? { opacity: 0, y: -8 }
          : { opacity: 1, y: 0 }
      }
      transition={{ duration: 0.25, ease: LEDGER_EASE }}
      className="space-y-4"
    >
      <div>
        <p className="landing-eyebrow text-ledger">Tài khoản InvoCheck</p>
        <h2 className="font-display text-[26px] leading-[1.2] font-semibold tracking-[-0.015em] text-ink mt-1">
          Đăng nhập vào sổ hoá đơn
        </h2>
        <p className="text-[13px] text-muted mt-1">
          Dùng username và mật khẩu bạn đã tạo. Dữ liệu đồng bộ tự động trên mọi thiết bị.
        </p>
      </div>

      {error && (
        <motion.div
          key={`err-${shakeKey}`}
          role="alert"
          animate={!prefersReduced ? { x: [0, -6, 6, -6, 6, 0] } : { x: 0 }}
          transition={{ duration: 0.3, ease: LEDGER_EASE }}
          className="rounded-[10px] border border-stamp-border bg-stamp-soft px-3.5 py-3 flex items-start gap-2.5 text-[13px] text-stamp"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2} />
          <span>{error}</span>
        </motion.div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <motion.div
          key={`fields-${shakeKey}`}
          animate={
            shakeKey > 0 && error && !prefersReduced
              ? { x: [0, -6, 6, -6, 6, 0] }
              : { x: 0 }
          }
          transition={{ duration: 0.3, ease: LEDGER_EASE }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label
              htmlFor="signin-username"
              className="block text-[13px] font-medium text-ink"
            >
              Username
            </label>
            <input
              id="signin-username"
              name="username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="vd: nguyen.vuong"
              className="w-full h-11 rounded-[8px] border border-line bg-surface px-3.5 text-[14px] font-mono text-ink placeholder:font-sans placeholder:text-muted/70 focus:outline-none focus:border-ledger focus:ring-2 focus:ring-ledger/15 transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="signin-password"
                className="block text-[13px] font-medium text-ink"
              >
                Mật khẩu
              </label>
              <Link
                href="/reset-password"
                className="text-[13px] font-medium text-ledger hover:underline"
              >
                Quên mật khẩu?
              </Link>
            </div>
            <div className="relative">
              <input
                id="signin-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu của bạn"
                className="w-full h-11 rounded-[8px] border border-line bg-surface pl-3.5 pr-11 text-[14px] text-ink placeholder:text-muted/70 focus:outline-none focus:border-ledger focus:ring-2 focus:ring-ledger/15 transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-[6px] text-muted hover:text-ink hover:bg-paper flex items-center justify-center cursor-pointer transition-colors"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" strokeWidth={1.85} />
                ) : (
                  <Eye className="w-4 h-4" strokeWidth={1.85} />
                )}
              </button>
            </div>
          </div>
        </motion.div>

        <TurnstileWidget
          onTokenChange={setTurnstileToken}
          resetSignal={turnstileReset}
        />

        <button
          type="submit"
          disabled={isPending || exiting}
          className="w-full h-11 rounded-[8px] bg-ledger-solid hover:bg-ledger-hover disabled:opacity-60 text-[#FFFDF8] text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          {isPending || exiting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{exiting ? 'Đang mở ứng dụng...' : 'Đang kiểm tra...'}</span>
            </>
          ) : (
            <>
              <span>Đăng nhập</span>
              <ArrowRight className="w-4 h-4" strokeWidth={2} />
            </>
          )}
        </button>
      </form>

      <div className="pt-3 border-t border-line text-center text-[13px] text-muted">
        Chưa có tài khoản?{' '}
        <Link
          href={nextPath && nextPath !== '/app' ? `/sign-up?next=${encodeURIComponent(nextPath)}` : '/sign-up'}
          className="font-semibold text-ledger hover:underline"
        >
          Đăng ký miễn phí
        </Link>
      </div>
    </motion.div>
  );
}
