export interface TurnstileVerificationResult {
  ok: boolean;
  skipped?: boolean;
  errorMessage?: string;
}

/**
 * Xác minh Cloudflare Turnstile ở máy chủ.
 * - Production: bắt buộc có TURNSTILE_SECRET_KEY và token hợp lệ.
 * - Development: nếu chưa cấu hình TURNSTILE_SECRET_KEY thì cho phép bỏ qua để test local thuận tiện.
 */
export async function verifyTurnstileToken(
  token: string | null | undefined,
  remoteIp?: string
): Promise<TurnstileVerificationResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();

  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      return {
        ok: false,
        errorMessage: 'Hệ thống xác minh bảo mật chưa được cấu hình. Vui lòng thử lại sau.',
      };
    }
    return { ok: true, skipped: true };
  }

  if (!token || !token.trim()) {
    return {
      ok: false,
      errorMessage: 'Vui lòng hoàn thành bước xác minh bảo mật trước khi tiếp tục.',
    };
  }

  try {
    const body = new URLSearchParams({
      secret,
      response: token.trim(),
    });
    if (remoteIp && remoteIp !== 'unknown') {
      body.set('remoteip', remoteIp);
    }

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      cache: 'no-store',
    });

    if (!res.ok) {
      return {
        ok: false,
        errorMessage: 'Không thể kết nối dịch vụ xác minh. Vui lòng thử lại.',
      };
    }

    const json = (await res.json()) as { success?: boolean };
    if (!json.success) {
      return {
        ok: false,
        errorMessage: 'Phiên xác minh đã hết hạn hoặc không hợp lệ. Vui lòng xác minh lại.',
      };
    }

    return { ok: true };
  } catch {
    return {
      ok: false,
      errorMessage: 'Lỗi mạng khi xác minh bảo mật. Vui lòng thử lại.',
    };
  }
}
