export const USERNAME_REGEX = /^[a-z0-9._]{4,20}$/;

export const CURRENT_TERMS_VERSION =
  process.env.NEXT_PUBLIC_TERMS_VERSION || '2026-12-29';

export const INTERNAL_EMAIL_DOMAIN = 'users.invocheck.app';

export const AUTH_CODE_TTL_MS = 15 * 60 * 1000; // 15 phút
export const AUTH_CODE_MAX_ATTEMPTS = 5;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function toInternalAuthEmail(username: string): string {
  return `${normalizeUsername(username)}@${INTERNAL_EMAIL_DOMAIN}`;
}

/**
 * Chỉ chấp nhận đường dẫn nội bộ an toàn (ngăn Open Redirect).
 */
export function sanitizeNextPath(raw?: string | null, fallback = '/app'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) return fallback;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return fallback;
  if (/[\r\n\t]/.test(trimmed)) return fallback;
  // Không cho redirect vòng lại chính các trang auth
  if (
    trimmed === '/sign-in' ||
    trimmed.startsWith('/sign-in?') ||
    trimmed === '/sign-up' ||
    trimmed.startsWith('/sign-up?') ||
    trimmed === '/reset-password' ||
    trimmed.startsWith('/reset-password?')
  ) {
    return fallback;
  }
  return trimmed;
}

/**
 * Che email khôi phục khi hiển thị ra giao diện, ví dụ: ng***@gmail.com.
 */
export function maskEmail(email: string): string {
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) return '***';
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  if (local.length <= 2) {
    return `${local[0]}***@${domain}`;
  }
  return `${local.slice(0, 2)}***@${domain}`;
}
