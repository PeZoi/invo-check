'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  MailCheck,
} from 'lucide-react';
import {
  resendRecoveryEmailCodeAction,
  signUpAction,
  verifyRecoveryEmailCodeAction,
} from '@/lib/auth/actions';
import { USERNAME_REGEX } from '@/lib/auth/constants';
import { cn } from '@/lib/utils/cn';
import { TermsCheckbox } from './TermsCheckbox';
import { TurnstileWidget } from './TurnstileWidget';

const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface SignUpFormProps {
  nextPath: string;
  freeSummary?: string;
  allowSignups?: boolean;
}

interface CompletedSignUpState {
  username: string;
  freeGranted: boolean;
  maskedRecoveryEmail: string | null;
  emailSent: boolean;
  emailDeliveryNote: string | null;
}

export function SignUpForm({
  nextPath,
  freeSummary = 'Gói Free dùng thử miễn phí',
  allowSignups = true,
}: SignUpFormProps) {
  const router = useRouter();
  const prefersReduced = useReducedMotion();
  const [isPending, startTransition] = useTransition();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [agreedTerms, setAgreedTerms] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);

  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({});
  const [formShakeKey, setFormShakeKey] = useState(0);
  const [termsShakeKey, setTermsShakeKey] = useState(0);

  // Trạng thái bước 2 (chỉ hiển thị nếu hết 3 suất Free hoặc có nhập email khôi phục)
  const [completed, setCompleted] = useState<CompletedSignUpState | null>(null);
  const [exiting, setExiting] = useState(false);

  // Xác minh email 6 số ngay tại bước 2 (không bắt buộc)
  const [verifyCode, setVerifyCode] = useState('');
  const [emailVerifyStatus, setEmailVerifyStatus] = useState<{
    verified: boolean;
    message: string | null;
    error: string | null;
  }>({ verified: false, message: null, error: null });
  const [isVerifyingEmail, startEmailTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    // Kiểm tra checkbox cam kết trước (mục 16: bấm nút khi chưa tích -> rung ô và báo lỗi)
    if (!agreedTerms) {
      setTermsShakeKey((k) => k + 1);
      setFieldErrors({
        agreedTerms: [
          'Bạn cần đọc và tích đồng ý với Điều khoản sử dụng và Chính sách dữ liệu.',
        ],
      });
      return;
    }

    const cleanUser = username.trim().toLowerCase();
    if (!USERNAME_REGEX.test(cleanUser)) {
      setFieldErrors({
        username: [
          'Username từ 4–20 ký tự, chỉ gồm chữ thường (a-z), số (0-9), dấu chấm (.) hoặc gạch dưới (_).',
        ],
      });
      setFormShakeKey((k) => k + 1);
      return;
    }

    if (password.length < 8) {
      setFieldErrors({ password: ['Mật khẩu cần tối thiểu 8 ký tự.'] });
      setFormShakeKey((k) => k + 1);
      return;
    }

    if (password !== confirmPassword) {
      setFieldErrors({ confirmPassword: ['Mật khẩu nhập lại chưa khớp.'] });
      setFormShakeKey((k) => k + 1);
      return;
    }

    startTransition(async () => {
      const res = await signUpAction({
        username: cleanUser,
        password,
        confirmPassword,
        recoveryEmail: recoveryEmail.trim(),
        agreedTerms,
        turnstileToken,
      });

      if (!res.ok) {
        setError(res.error);
        if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        if (res.fieldErrors?.agreedTerms) {
          setTermsShakeKey((k) => k + 1);
        } else {
          setFormShakeKey((k) => k + 1);
        }
        setTurnstileReset((n) => n + 1);
        return;
      }

      // Nếu đủ suất Free và không có email cần xác minh ngay -> vào thẳng ứng dụng
      if (res.freeGranted && !res.maskedRecoveryEmail) {
        setExiting(true);
        const delay = prefersReduced ? 0 : 250;
        setTimeout(() => {
          router.push(nextPath || '/app');
          router.refresh();
        }, delay);
        return;
      }

      setCompleted({
        username: res.username,
        freeGranted: res.freeGranted,
        maskedRecoveryEmail: res.maskedRecoveryEmail,
        emailSent: res.emailSent,
        emailDeliveryNote: res.emailDeliveryNote,
      });
    });
  };

  const handleVerifyEmailCode = (e: React.FormEvent) => {
    e.preventDefault();
    setEmailVerifyStatus({ verified: false, message: null, error: null });
    startEmailTransition(async () => {
      const res = await verifyRecoveryEmailCodeAction({ code: verifyCode });
      if (!res.ok) {
        setEmailVerifyStatus({ verified: false, message: null, error: res.error });
        return;
      }
      setEmailVerifyStatus({ verified: true, message: res.message, error: null });
    });
  };

  const handleResendCode = () => {
    setEmailVerifyStatus((prev) => ({ ...prev, message: null, error: null }));
    startEmailTransition(async () => {
      const res = await resendRecoveryEmailCodeAction();
      if (!res.ok) {
        setEmailVerifyStatus((prev) => ({ ...prev, error: res.error }));
        return;
      }
      setEmailVerifyStatus((prev) => ({ ...prev, message: res.message, error: null }));
    });
  };

  const handleEnterApp = () => {
    setExiting(true);
    const delay = prefersReduced ? 0 : 250;
    setTimeout(() => {
      router.push(nextPath || '/app');
      router.refresh();
    }, delay);
  };

  // Bước 2 (chỉ hiển thị khi hết suất thiết bị hoặc có nhập email khôi phục để xác minh)
  if (completed) {
    return (
      <motion.div
        animate={
          exiting && !prefersReduced
            ? { opacity: 0, y: -8 }
            : { opacity: 1, y: 0 }
        }
        transition={{ duration: 0.25, ease: LEDGER_EASE }}
        className="space-y-5"
      >
        <div>
          <div className="inline-flex items-center gap-1.5 text-[12px] font-mono uppercase tracking-[0.1em] text-ledger font-semibold">
            <CheckCircle2 className="w-4 h-4" strokeWidth={2} />
            <span>Tạo tài khoản thành công</span>
          </div>
          <h2 className="font-display text-[28px] leading-[1.2] font-semibold tracking-[-0.015em] text-ink mt-1.5">
            Chào mừng, <span className="font-mono text-[24px]">{completed.username}</span>
          </h2>
          <p className="text-[14px] text-muted mt-1">
            Tài khoản của bạn đã sẵn sàng sử dụng.
          </p>
        </div>

        {/* Cảnh báo nếu thiết bị đã dùng hết 3 suất Free (mục 15) */}
        {!completed.freeGranted && (
          <div
            role="status"
            className="rounded-[12px] border border-amber-border bg-amber-soft p-4 space-y-2 text-[13px]"
          >
            <div className="flex items-start gap-2.5 text-amber font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2} />
              <span>Thiết bị này đã dùng hết 3 suất miễn phí</span>
            </div>
            <p className="text-ink/90 leading-relaxed">
              Tài khoản của bạn vẫn hoạt động và nâng cấp gói Pro bất cứ lúc nào, nhưng
              không được cấp thêm lượt Free. Nếu bạn dùng máy chung tại văn phòng và cần
              hỗ trợ mở suất, hãy gửi yêu cầu cho chúng tôi.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/pricing"
                className="font-semibold text-ledger underline underline-offset-2"
              >
                Xem gói Pro
              </Link>
              <Link
                href="/support"
                className="font-semibold text-amber underline underline-offset-2"
              >
                Tạo ticket hỗ trợ
              </Link>
            </div>
          </div>
        )}

        {/* Xác minh email khôi phục 6 số (nếu người dùng có nhập) */}
        {completed.maskedRecoveryEmail && (
          <div className="rounded-[12px] border border-line bg-paper p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <MailCheck className="w-4 h-4 text-ledger shrink-0 mt-0.5" strokeWidth={1.9} />
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-ink">
                  Xác minh email khôi phục ({completed.maskedRecoveryEmail})
                </p>
                <p className="text-[12px] text-muted mt-0.5">
                  {completed.emailSent
                    ? 'Chúng tôi đã gửi mã 6 số (hạn 15 phút). Bạn có thể nhập ngay hoặc xác minh sau trong Cài đặt.'
                    : completed.emailDeliveryNote ||
                      'Bạn vẫn dùng ứng dụng bình thường và xác minh sau trong Cài đặt.'}
                </p>
              </div>
            </div>

            {emailVerifyStatus.verified ? (
              <div className="rounded-[8px] border border-ledger-border bg-ledger-soft px-3 py-2 text-[13px] text-ledger font-medium flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{emailVerifyStatus.message}</span>
              </div>
            ) : (
              completed.emailSent && (
                <form onSubmit={handleVerifyEmailCode} className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={verifyCode}
                      onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="Nhập mã 6 số"
                      aria-label="Mã xác minh email 6 số"
                      className="flex-1 h-11 rounded-[8px] border border-line bg-surface px-3.5 font-mono text-[15px] tracking-[0.2em] text-ink focus:outline-none focus:border-ledger"
                    />
                    <button
                      type="submit"
                      disabled={isVerifyingEmail || verifyCode.length !== 6}
                      className="h-11 px-4 rounded-[8px] border border-line bg-surface hover:border-ink disabled:opacity-50 text-[13px] font-semibold text-ink cursor-pointer transition-colors"
                    >
                      {isVerifyingEmail ? 'Đang kiểm...' : 'Xác minh'}
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[12px]">
                    {emailVerifyStatus.error ? (
                      <span className="text-stamp">{emailVerifyStatus.error}</span>
                    ) : emailVerifyStatus.message ? (
                      <span className="text-ledger">{emailVerifyStatus.message}</span>
                    ) : (
                      <span className="text-muted">Chưa xác minh vẫn dùng app bình thường.</span>
                    )}
                    <button
                      type="button"
                      disabled={isVerifyingEmail}
                      onClick={handleResendCode}
                      className="font-medium text-ledger hover:underline cursor-pointer shrink-0 ml-2"
                    >
                      Gửi lại mã
                    </button>
                  </div>
                </form>
              )
            )}
          </div>
        )}

        <button
          type="button"
          disabled={exiting}
          onClick={handleEnterApp}
          className={cn(
            'w-full h-11 rounded-[8px] bg-ledger-solid text-[#FFFDF8] text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-all',
            !exiting
              ? 'hover:bg-ledger-hover cursor-pointer'
              : 'opacity-60 cursor-not-allowed'
          )}
        >
          {exiting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Đang mở ứng dụng...</span>
            </>
          ) : (
            <>
              <span>Vào ứng dụng</span>
              <ArrowRight className="w-4 h-4" strokeWidth={2} />
            </>
          )}
        </button>
      </motion.div>
    );
  }

  // Bước 1: Form tạo tài khoản
  return (
    <div className="space-y-4">
      <div>
        <p className="landing-eyebrow text-ledger">Bắt đầu miễn phí</p>
        <h2 className="font-display text-[26px] leading-[1.2] font-semibold tracking-[-0.015em] text-ink mt-1">
          Tạo tài khoản InvoCheck
        </h2>
        <p className="text-[13px] text-muted mt-1">
          {freeSummary}. Không cần thẻ, không hỏi số điện thoại hay họ tên.
        </p>
      </div>

      {!allowSignups && (
        <div
          role="alert"
          className="rounded-[10px] border border-amber-border bg-amber-soft px-3.5 py-3 flex items-start gap-2.5 text-[13px] text-amber"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2} />
          <span>Hệ thống hiện tạm ngừng nhận đăng ký tài khoản mới. Vui lòng quay lại sau.</span>
        </div>
      )}

      {error && (
        <motion.div
          key={`signup-err-${formShakeKey}`}
          role="alert"
          animate={!prefersReduced ? { x: [0, -6, 6, -6, 6, 0] } : { x: 0 }}
          transition={{ duration: 0.3, ease: LEDGER_EASE }}
          className="rounded-[10px] border border-stamp-border bg-stamp-soft px-3.5 py-3 flex items-start gap-2.5 text-[13px] text-stamp"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2} />
          <span>{error}</span>
        </motion.div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3" noValidate>
        <motion.div
          key={`signup-fields-${formShakeKey}`}
          animate={
            formShakeKey > 0 && !prefersReduced
              ? { x: [0, -6, 6, -6, 6, 0] }
              : { x: 0 }
          }
          transition={{ duration: 0.3, ease: LEDGER_EASE }}
          className="space-y-3"
        >
          {/* Username */}
          <div className="space-y-1.5">
            <label
              htmlFor="signup-username"
              className="block text-[13px] font-medium text-ink"
            >
              Username <span className="text-stamp">*</span>
            </label>
            <input
              id="signup-username"
              name="username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="vd: vuong.kd2026"
              aria-invalid={Boolean(fieldErrors.username?.[0])}
              className={cn(
                'w-full h-11 rounded-[8px] border bg-surface px-3.5 text-[14px] font-mono text-ink placeholder:font-sans placeholder:text-muted/70 focus:outline-none focus:ring-2 transition-colors',
                fieldErrors.username?.[0]
                  ? 'border-stamp focus:border-stamp focus:ring-stamp/15'
                  : 'border-line focus:border-ledger focus:ring-ledger/15'
              )}
            />
            {fieldErrors.username?.[0] ? (
              <p className="text-[12px] text-stamp">{fieldErrors.username[0]}</p>
            ) : (
              <p className="text-[12px] text-muted">
                4–20 ký tự: chữ thường (a-z), số (0-9), dấu chấm (.) hoặc gạch dưới (_).
              </p>
            )}
          </div>

          {/* Mật khẩu & Nhập lại mật khẩu (2 cột trên desktop để gọn trong 1 màn hình) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="signup-password"
                className="block text-[13px] font-medium text-ink"
              >
                Mật khẩu <span className="text-stamp">*</span>
              </label>
              <div className="relative">
                <input
                  id="signup-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Tối thiểu 8 ký tự"
                  aria-invalid={Boolean(fieldErrors.password?.[0])}
                  className={cn(
                    'w-full h-11 rounded-[8px] border bg-surface pl-3 pr-10 text-[14px] text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 transition-colors',
                    fieldErrors.password?.[0]
                      ? 'border-stamp focus:border-stamp focus:ring-stamp/15'
                      : 'border-line focus:border-ledger focus:ring-ledger/15'
                  )}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-[6px] text-muted hover:text-ink hover:bg-paper flex items-center justify-center cursor-pointer transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" strokeWidth={1.85} />
                  ) : (
                    <Eye className="w-4 h-4" strokeWidth={1.85} />
                  )}
                </button>
              </div>
              {fieldErrors.password?.[0] && (
                <p className="text-[12px] text-stamp">{fieldErrors.password[0]}</p>
              )}
            </div>

            <div className="space-y-1">
              <label
                htmlFor="signup-confirm-password"
                className="block text-[13px] font-medium text-ink"
              >
                Nhập lại mật khẩu <span className="text-stamp">*</span>
              </label>
              <div className="relative">
                <input
                  id="signup-confirm-password"
                  name="confirmPassword"
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu"
                  aria-invalid={Boolean(fieldErrors.confirmPassword?.[0])}
                  className={cn(
                    'w-full h-11 rounded-[8px] border bg-surface pl-3 pr-10 text-[14px] text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 transition-colors',
                    fieldErrors.confirmPassword?.[0]
                      ? 'border-stamp focus:border-stamp focus:ring-stamp/15'
                      : 'border-line focus:border-ledger focus:ring-ledger/15'
                  )}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((prev) => !prev)}
                  aria-label={showConfirm ? 'Ẩn mật khẩu nhập lại' : 'Hiện mật khẩu nhập lại'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-[6px] text-muted hover:text-ink hover:bg-paper flex items-center justify-center cursor-pointer transition-colors"
                >
                  {showConfirm ? (
                    <EyeOff className="w-4 h-4" strokeWidth={1.85} />
                  ) : (
                    <Eye className="w-4 h-4" strokeWidth={1.85} />
                  )}
                </button>
              </div>
              {fieldErrors.confirmPassword?.[0] && (
                <p className="text-[12px] text-stamp">{fieldErrors.confirmPassword[0]}</p>
              )}
            </div>
          </div>

          {/* Email khôi phục (không bắt buộc) */}
          <div className="space-y-1.5">
            <label
              htmlFor="signup-recovery-email"
              className="block text-[13px] font-medium text-ink"
            >
              Email khôi phục{' '}
              <span className="font-normal text-muted">(không bắt buộc)</span>
            </label>
            <input
              id="signup-recovery-email"
              name="recoveryEmail"
              type="email"
              autoComplete="email"
              value={recoveryEmail}
              onChange={(e) => setRecoveryEmail(e.target.value)}
              placeholder="tenban@gmail.com"
              aria-invalid={Boolean(fieldErrors.recoveryEmail?.[0])}
              className={cn(
                'w-full h-11 rounded-[8px] border bg-surface px-3.5 text-[14px] text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 transition-colors',
                fieldErrors.recoveryEmail?.[0]
                  ? 'border-stamp focus:border-stamp focus:ring-stamp/15'
                  : 'border-line focus:border-ledger focus:ring-ledger/15'
              )}
            />
            {fieldErrors.recoveryEmail?.[0] ? (
              <p className="text-[12px] text-stamp">{fieldErrors.recoveryEmail[0]}</p>
            ) : (
              <p className="text-[12px] text-muted">
                Chỉ dùng để lấy lại mật khẩu. Bỏ trống cũng được.
              </p>
            )}
          </div>
        </motion.div>

        {/* Checkbox cam kết bắt buộc (mục 16) */}
        <TermsCheckbox
          checked={agreedTerms}
          onChange={(next) => {
            setAgreedTerms(next);
            if (next) {
              setFieldErrors((prev) => ({ ...prev, agreedTerms: undefined }));
            }
          }}
          error={fieldErrors.agreedTerms?.[0] || null}
          shakeKey={termsShakeKey}
        />

        <TurnstileWidget
          onTokenChange={setTurnstileToken}
          resetSignal={turnstileReset}
        />

        {/* Chưa tích checkbox thì nút mờ; bấm vào vẫn kích hoạt rung ô checkbox & báo lỗi */}
        <button
          type="submit"
          disabled={isPending}
          className={cn(
            'w-full h-11 rounded-[8px] bg-ledger-solid text-[#FFFDF8] text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer',
            agreedTerms
              ? 'hover:bg-ledger-hover'
              : 'opacity-55 hover:opacity-65'
          )}
        >
          {isPending ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Đang tạo tài khoản...</span>
            </>
          ) : (
            <>
              <span>Tạo tài khoản</span>
              <ArrowRight className="w-4 h-4" strokeWidth={2} />
            </>
          )}
        </button>
      </form>

      <div className="pt-3 border-t border-line text-center text-[13px] text-muted">
        Đã có tài khoản?{' '}
        <Link
          href={nextPath && nextPath !== '/app' ? `/sign-in?next=${encodeURIComponent(nextPath)}` : '/sign-in'}
          className="font-semibold text-ledger hover:underline"
        >
          Đăng nhập ngay
        </Link>
      </div>
    </div>
  );
}
