'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
} from 'lucide-react';
import {
  requestPasswordResetEmailAction,
  resetPasswordWithEmailCodeAction,
} from '@/lib/auth/actions';
import { TurnstileWidget } from './TurnstileWidget';

const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function ResetPasswordForm() {
  const prefersReduced = useReducedMotion();
  const [isPending, startTransition] = useTransition();

  const [username, setUsername] = useState('');
  const [emailStep, setEmailStep] = useState<'request' | 'confirm'>('request');
  const [emailCode, setEmailCode] = useState('');
  const [emailRequestNotice, setEmailRequestNotice] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  const resetFeedback = () => {
    setError(null);
    setSuccessMessage(null);
  };

  const handleRequestEmailCode = (e: React.FormEvent) => {
    e.preventDefault();
    resetFeedback();

    startTransition(async () => {
      const res = await requestPasswordResetEmailAction({
        username,
        turnstileToken,
      });

      setTurnstileReset((n) => n + 1);
      if (!res.ok) {
        setError(res.error);
        setShakeKey((k) => k + 1);
        return;
      }

      setEmailRequestNotice(res.message);
      setEmailStep('confirm');
    });
  };

  const handleConfirmEmailReset = (e: React.FormEvent) => {
    e.preventDefault();
    resetFeedback();

    startTransition(async () => {
      const res = await resetPasswordWithEmailCodeAction({
        username,
        code: emailCode,
        newPassword,
        confirmPassword,
        turnstileToken,
      });

      setTurnstileReset((n) => n + 1);
      if (!res.ok) {
        setError(res.error);
        setShakeKey((k) => k + 1);
        return;
      }

      setSuccessMessage(res.message);
    });
  };

  if (successMessage) {
    return (
      <div className="space-y-5">
        <div className="rounded-[12px] border border-ledger-border bg-ledger-soft p-4 flex items-start gap-2.5 text-[14px] text-ledger">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={2} />
          <div>
            <p className="font-semibold">Đặt lại mật khẩu thành công</p>
            <p className="text-[13px] mt-0.5 text-ink/90">{successMessage}</p>
          </div>
        </div>

        <Link
          href="/sign-in"
          className="w-full h-11 rounded-[8px] bg-ledger-solid hover:bg-ledger-hover text-[#FFFDF8] text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
        >
          <span>Quay lại đăng nhập</span>
          <ArrowRight className="w-4 h-4" strokeWidth={2} />
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/sign-in"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" strokeWidth={2} />
          <span>Quay lại đăng nhập</span>
        </Link>
        <h2 className="font-display text-[26px] leading-[1.2] font-semibold tracking-[-0.015em] text-ink mt-2.5">
          Khôi phục mật khẩu
        </h2>
        <p className="text-[13px] text-muted mt-1">
          Nhận mã 6 số qua email khôi phục đã xác minh hoặc liên hệ hỗ trợ để đặt lại mật khẩu.
        </p>
      </div>

      {error && (
        <motion.div
          key={`reset-err-${shakeKey}`}
          role="alert"
          animate={!prefersReduced ? { x: [0, -6, 6, -6, 6, 0] } : { x: 0 }}
          transition={{ duration: 0.3, ease: LEDGER_EASE }}
          className="rounded-[10px] border border-stamp-border bg-stamp-soft px-3.5 py-3 flex items-start gap-2.5 text-[13px] text-stamp"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2} />
          <span>{error}</span>
        </motion.div>
      )}

      {emailStep === 'request' ? (
        <form onSubmit={handleRequestEmailCode} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label
              htmlFor="reset-email-username"
              className="block text-[13px] font-medium text-ink"
            >
              Username tài khoản
            </label>
            <input
              id="reset-email-username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="vd: nguyen.vuong"
              className="w-full h-11 rounded-[8px] border border-line bg-surface px-3.5 text-[14px] font-mono text-ink placeholder:font-sans placeholder:text-muted/70 focus:outline-none focus:border-ledger focus:ring-2 focus:ring-ledger/15"
            />
          </div>

          <TurnstileWidget
            onTokenChange={setTurnstileToken}
            resetSignal={turnstileReset}
          />

          <button
            type="submit"
            disabled={isPending}
            className="w-full h-11 rounded-[8px] bg-ledger-solid hover:bg-ledger-hover disabled:opacity-60 text-[#FFFDF8] text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Đang xử lý...</span>
              </>
            ) : (
              <>
                <span>Gửi mã 6 số qua email</span>
                <ArrowRight className="w-4 h-4" strokeWidth={2} />
              </>
            )}
          </button>
        </form>
      ) : (
        <form onSubmit={handleConfirmEmailReset} className="space-y-4" noValidate>
          {emailRequestNotice && (
            <div className="rounded-[10px] border border-ledger-border bg-ledger-soft px-3.5 py-3 text-[13px] text-ledger">
              {emailRequestNotice}
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="reset-email-code"
              className="block text-[13px] font-medium text-ink"
            >
              Mã 6 số từ email (hạn 15 phút)
            </label>
            <input
              id="reset-email-code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={emailCode}
              onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, ''))}
              placeholder="000000"
              className="w-full h-11 rounded-[8px] border border-line bg-surface px-3.5 font-mono text-[16px] tracking-[0.25em] text-ink focus:outline-none focus:border-ledger focus:ring-2 focus:ring-ledger/15"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="reset-email-new-password"
              className="block text-[13px] font-medium text-ink"
            >
              Mật khẩu mới
            </label>
            <div className="relative">
              <input
                id="reset-email-new-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Tối thiểu 8 ký tự"
                className="w-full h-11 rounded-[8px] border border-line bg-surface pl-3.5 pr-11 text-[14px] text-ink focus:outline-none focus:border-ledger focus:ring-2 focus:ring-ledger/15"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-[6px] text-muted hover:text-ink flex items-center justify-center cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="reset-email-confirm-password"
              className="block text-[13px] font-medium text-ink"
            >
              Nhập lại mật khẩu mới
            </label>
            <input
              id="reset-email-confirm-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Nhập lại mật khẩu mới"
              className="w-full h-11 rounded-[8px] border border-line bg-surface px-3.5 text-[14px] text-ink focus:outline-none focus:border-ledger focus:ring-2 focus:ring-ledger/15"
            />
          </div>

          <TurnstileWidget
            onTokenChange={setTurnstileToken}
            resetSignal={turnstileReset}
          />

          <button
            type="submit"
            disabled={isPending}
            className="w-full h-11 rounded-[8px] bg-ledger-solid hover:bg-ledger-hover disabled:opacity-60 text-[#FFFDF8] text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Đang đặt lại...</span>
              </>
            ) : (
              <span>Đặt lại mật khẩu</span>
            )}
          </button>
        </form>
      )}

      <div className="pt-3 border-t border-line text-center text-[13px] text-muted">
        Chưa có email khôi phục hoặc cần hỗ trợ?{' '}
        <Link href="/support" className="font-semibold text-ledger hover:underline">
          Gửi yêu cầu hỗ trợ
        </Link>
      </div>
    </div>
  );
}
