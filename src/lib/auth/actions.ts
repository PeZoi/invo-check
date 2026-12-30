'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createSupabaseServerClient, getServerAuthClaims } from '@/lib/supabase/server';
import {
  AUTH_CODE_TTL_MS,
  CURRENT_TERMS_VERSION,
  USERNAME_REGEX,
  maskEmail,
  sanitizeNextPath,
  toInternalAuthEmail,
} from './constants';
import {
  generateSixDigitCode,
  sha256Hex,
} from './crypto';
import { getOrCreateDeviceCookieHash } from './device';
import { sendAuthCodeEmail } from './mailer';
import { consumeRateLimit, getClientIp, getClientIpHash } from './rate-limit';
import { verifyTurnstileToken } from './turnstile';

// ============================================================================
// Schemas (Zod v4)
// ============================================================================

const usernameSchema = z
  .string()
  .trim()
  .transform((v) => v.toLowerCase())
  .pipe(
    z
      .string()
      .min(4, 'Username cần từ 4 đến 20 ký tự.')
      .max(20, 'Username cần từ 4 đến 20 ký tự.')
      .regex(
        USERNAME_REGEX,
        'Username chỉ gồm chữ thường (a-z), chữ số (0-9), dấu chấm (.) và gạch dưới (_).'
      )
  );

const passwordSchema = z
  .string()
  .min(8, 'Mật khẩu cần tối thiểu 8 ký tự.')
  .max(128, 'Mật khẩu tối đa 128 ký tự.');

const optionalRecoveryEmailSchema = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v.toLowerCase() : ''))
  .refine(
    (v) => v === '' || z.email().safeParse(v).success,
    'Email khôi phục không đúng định dạng.'
  );

const signUpSchema = z
  .object({
    username: usernameSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
    recoveryEmail: optionalRecoveryEmailSchema,
    agreedTerms: z.boolean(),
    turnstileToken: z.string().optional().default(''),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Mật khẩu nhập lại chưa khớp.',
  })
  .refine((data) => data.agreedTerms === true, {
    path: ['agreedTerms'],
    message: 'Bạn cần đọc và tích đồng ý với Điều khoản sử dụng và Chính sách dữ liệu.',
  });

const signInSchema = z.object({
  username: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập username.')
    .transform((v) => v.toLowerCase()),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu.'),
  next: z.string().optional(),
  turnstileToken: z.string().optional().default(''),
});

const verifyCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Mã xác minh gồm đúng 6 chữ số.'),
});

// ============================================================================
// Return Types
// ============================================================================

export type SignUpActionResult =
  | {
      ok: true;
      username: string;
      freeGranted: boolean;
      maskedRecoveryEmail: string | null;
      emailSent: boolean;
      emailDeliveryNote: string | null;
    }
  | {
      ok: false;
      error: string;
      fieldErrors?: Record<string, string[] | undefined>;
    };

export type SignInActionResult =
  | { ok: true; redirectTo: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[] | undefined> };

export type SimpleActionResult =
  | { ok: true; message: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[] | undefined> };

// ============================================================================
// 1. Đăng ký tài khoản (dùng Publishable key + supabase.auth.signUp)
// ============================================================================

export async function signUpAction(input: {
  username: string;
  password: string;
  confirmPassword: string;
  recoveryEmail?: string;
  agreedTerms: boolean;
  turnstileToken?: string;
}): Promise<SignUpActionResult> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    const firstMsg =
      flat.formErrors[0] ||
      Object.values(flat.fieldErrors).flat()[0] ||
      'Thông tin đăng ký chưa hợp lệ.';
    return {
      ok: false,
      error: firstMsg,
      fieldErrors: flat.fieldErrors,
    };
  }

  const { username, password, recoveryEmail, turnstileToken } = parsed.data;
  const [clientIp, ipHash] = await Promise.all([getClientIp(), getClientIpHash()]);

  // Giới hạn tốc độ ngưỡng rộng theo IP (20 đăng ký/giờ để không khoá văn phòng)
  const ipRate = await consumeRateLimit(`signup:ip:${ipHash}`, 20, 3600);
  if (!ipRate.allowed) {
    return {
      ok: false,
      error:
        'Mạng hiện tại có quá nhiều lượt đăng ký trong giờ qua. Vui lòng xác minh lại và thử lại sau ít phút.',
    };
  }

  // Xác minh Cloudflare Turnstile
  const turnstile = await verifyTurnstileToken(turnstileToken, clientIp);
  if (!turnstile.ok) {
    return { ok: false, error: turnstile.errorMessage || 'Xác minh bảo mật thất bại.' };
  }

  const supabase = await createSupabaseServerClient();

  // Kiểm tra trùng username qua RPC check_username_available
  const { data: isAvailable } = await supabase.rpc('check_username_available', {
    p_username: username,
  });

  if (isAvailable === false) {
    return {
      ok: false,
      error: 'Username này đã có người sử dụng. Hãy chọn tên khác.',
      fieldErrors: { username: ['Username này đã được dùng.'] },
    };
  }

  const consentedAt = new Date().toISOString();
  const internalEmail = toInternalAuthEmail(username);

  const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
    email: internalEmail,
    password,
    options: {
      data: {
        username,
        terms_version: CURRENT_TERMS_VERSION,
        consented_at: consentedAt,
      },
    },
  });

  if (signUpError || !signUpData.user) {
    const msg = signUpError?.message?.toLowerCase() || '';
    if (msg.includes('already') || msg.includes('registered') || msg.includes('duplicate')) {
      return {
        ok: false,
        error: 'Username này đã có người sử dụng. Hãy chọn tên khác.',
        fieldErrors: { username: ['Username này đã được dùng.'] },
      };
    }
    if (msg.includes('signups not allowed') || msg.includes('disabled')) {
      return {
        ok: false,
        error:
          'Đăng ký đang tạm tắt trên Supabase Auth. Hãy bật "Allow new users to sign up" và tắt "Confirm email" trong Supabase Dashboard.',
      };
    }
    if (msg.includes('rate limit') || msg.includes('too many')) {
      return {
        ok: false,
        error:
          'Supabase Auth đang giới hạn tần suất gửi email xác nhận. Hãy tắt "Confirm email" trong Supabase Dashboard → Authentication → Providers → Email rồi thử lại.',
      };
    }
    return {
      ok: false,
      error: 'Không thể tạo tài khoản lúc này. Vui lòng thử lại sau.',
    };
  }

  // Đảm bảo có phiên đăng nhập ngay (nếu Confirm email chưa tắt thì báo rõ)
  if (!signUpData.session) {
    const { data: loginData } = await supabase.auth.signInWithPassword({
      email: internalEmail,
      password,
    });
    if (!loginData.session) {
      return {
        ok: false,
        error:
          'Tài khoản vừa tạo cần tắt "Confirm email" trong Supabase Auth → Email Provider để đăng nhập ngay bằng username.',
      };
    }
  }

  const userId = signUpData.user.id;

  // Nhận diện thiết bị qua cookie httpOnly có chữ ký (chỉ chạy 1 lần)
  const cookieHash = await getOrCreateDeviceCookieHash();

  let freeGranted = true;
  const { data: deviceGrant, error: deviceErr } = await supabase.rpc('register_my_device', {
    p_cookie_hash: cookieHash,
  });

  if (!deviceErr && typeof deviceGrant === 'boolean') {
    freeGranted = deviceGrant;
  }

  // Nếu người dùng nhập email khôi phục -> lưu bảng riêng và gửi mã xác minh 6 số
  let maskedRecoveryEmail: string | null = null;
  let emailSent = false;
  let emailDeliveryNote: string | null = null;

  if (recoveryEmail) {
    maskedRecoveryEmail = maskEmail(recoveryEmail);
    const code = generateSixDigitCode();
    const codeSha256 = sha256Hex(`${userId}:verify_email:${code}`);
    const expiresAt = new Date(Date.now() + AUTH_CODE_TTL_MS).toISOString();

    await supabase.rpc('upsert_my_recovery_email', {
      p_email: recoveryEmail,
      p_code_sha256: codeSha256,
      p_expires_at: expiresAt,
    });

    const mailResult = await sendAuthCodeEmail({
      userId,
      toEmail: recoveryEmail,
      username,
      code,
      purpose: 'verify_email',
    });

    emailSent = mailResult.sent;
    if (!mailResult.sent) {
      emailDeliveryNote =
        mailResult.reason === 'rate_limited'
          ? 'Đã đạt giới hạn gửi thư trong ngày. Bạn vẫn dùng app bình thường và xác minh email sau trong Cài đặt.'
          : 'Hệ thống gửi thư chưa sẵn sàng lúc này. Bạn vẫn dùng app bình thường và xác minh email sau trong Cài đặt.';
    }
  }

  return {
    ok: true,
    username,
    freeGranted,
    maskedRecoveryEmail,
    emailSent,
    emailDeliveryNote,
  };
}

// ============================================================================
// 2. Đăng nhập (username + mật khẩu, báo lỗi chung, giới hạn theo username)
// ============================================================================

export async function signInAction(input: {
  username: string;
  password: string;
  next?: string;
  turnstileToken?: string;
}): Promise<SignInActionResult> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    return {
      ok: false,
      error: Object.values(flat.fieldErrors).flat()[0] || 'Vui lòng nhập đầy đủ thông tin.',
      fieldErrors: flat.fieldErrors,
    };
  }

  const { username, password, next, turnstileToken } = parsed.data;
  const [clientIp, ipHash] = await Promise.all([getClientIp(), getClientIpHash()]);

  const turnstile = await verifyTurnstileToken(turnstileToken, clientIp);
  if (!turnstile.ok) {
    return { ok: false, error: turnstile.errorMessage || 'Xác minh bảo mật thất bại.' };
  }

  const [userRate, ipRate] = await Promise.all([
    consumeRateLimit(`signin:user:${username}`, 8, 900),
    consumeRateLimit(`signin:ip:${ipHash}`, 60, 900),
  ]);

  if (!userRate.allowed || !ipRate.allowed) {
    return {
      ok: false,
      error: 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng đợi 15 phút rồi thử lại.',
    };
  }

  const supabase = await createSupabaseServerClient();
  const internalEmail = toInternalAuthEmail(username);
  const { data, error } = await supabase.auth.signInWithPassword({
    email: internalEmail,
    password,
  });

  if (error || !data.user) {
    return {
      ok: false,
      error: 'Sai username hoặc mật khẩu.',
    };
  }

  // Ghi nhận thiết bị nếu tài khoản chưa gắn thiết bị trước đó
  try {
    const cookieHash = await getOrCreateDeviceCookieHash();
    await supabase.rpc('register_my_device', {
      p_cookie_hash: cookieHash,
    });
  } catch {
    // Không chặn đăng nhập nếu ghi nhận thiết bị tạm lỗi
  }

  return {
    ok: true,
    redirectTo: sanitizeNextPath(next, '/app'),
  };
}

// ============================================================================
// 3. Đăng xuất
// ============================================================================

export async function signOutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect('/sign-in');
}

// ============================================================================
// 4. Xác minh & gửi lại mã 6 số cho email khôi phục (tài khoản đang đăng nhập)
// ============================================================================

export async function verifyRecoveryEmailCodeAction(input: {
  code: string;
}): Promise<SimpleActionResult> {
  const claims = await getServerAuthClaims();
  if (!claims) {
    return { ok: false, error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' };
  }

  const parsed = verifyCodeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Mã xác minh phải gồm đúng 6 chữ số.' };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('verify_my_recovery_email_code', {
    p_code: parsed.data.code,
  });

  if (error || !Array.isArray(data) || data.length === 0) {
    return { ok: false, error: 'Không thể xác minh mã lúc này. Vui lòng thử lại.' };
  }

  const row = data[0];
  if (row.status === 'ok') {
    return { ok: true, message: 'Email khôi phục đã được xác minh thành công.' };
  }
  if (row.status === 'expired') {
    return { ok: false, error: 'Mã xác minh đã hết hạn (quá 15 phút). Hãy yêu cầu gửi mã mới.' };
  }
  if (row.status === 'too_many') {
    return { ok: false, error: 'Bạn đã nhập sai quá 5 lần. Hãy yêu cầu gửi mã mới.' };
  }
  if (row.status === 'invalid') {
    const left = Number(row.attempts_left ?? 0);
    return {
      ok: false,
      error:
        left > 0
          ? `Mã xác minh chưa đúng (còn ${left} lần thử).`
          : 'Bạn đã nhập sai quá 5 lần. Hãy yêu cầu gửi mã mới.',
    };
  }

  return { ok: false, error: 'Không có mã xác minh nào đang hoạt động. Hãy yêu cầu gửi lại.' };
}

export async function resendRecoveryEmailCodeAction(): Promise<SimpleActionResult> {
  const claims = await getServerAuthClaims();
  if (!claims) {
    return { ok: false, error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' };
  }

  const code = generateSixDigitCode();
  const codeSha256 = sha256Hex(`${claims.userId}:verify_email:${code}`);
  const expiresAt = new Date(Date.now() + AUTH_CODE_TTL_MS).toISOString();

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('issue_my_verify_email_code', {
    p_code_sha256: codeSha256,
    p_expires_at: expiresAt,
  });

  if (error || !Array.isArray(data) || data.length === 0) {
    return { ok: false, error: 'Tài khoản chưa có email khôi phục.' };
  }

  const row = data[0];
  if (row.already_verified) {
    return { ok: true, message: 'Email khôi phục đã được xác minh trước đó.' };
  }

  const mailResult = await sendAuthCodeEmail({
    userId: claims.userId,
    toEmail: row.email,
    username: row.username || 'tai-khoan',
    code,
    purpose: 'verify_email',
  });

  if (!mailResult.sent) {
    return {
      ok: false,
      error:
        mailResult.reason === 'rate_limited'
          ? 'Bạn đã gửi quá nhiều yêu cầu trong hôm nay. Vui lòng thử lại vào ngày mai.'
          : 'Không thể gửi email lúc này. Vui lòng thử lại sau.',
    };
  }

  return {
    ok: true,
    message: `Đã gửi mã xác minh mới tới ${maskEmail(row.email)}.`,
  };
}

// ============================================================================
// 5. Quên mật khẩu (khi hệ thống chạy ở chế độ chỉ dùng Publishable key)
// ============================================================================

const PASSWORD_RESET_SUPPORT_NOTICE =
  'Chế độ chỉ dùng Publishable Key không cho phép đặt lại mật khẩu tự động không cần đăng nhập. Vui lòng gửi yêu cầu hỗ trợ tại trang /support kèm username để quản trị viên hỗ trợ.';

export async function requestPasswordResetEmailAction(_input: {
  username: string;
  turnstileToken?: string;
}): Promise<SimpleActionResult> {
  void _input;
  return { ok: false, error: PASSWORD_RESET_SUPPORT_NOTICE };
}

export async function resetPasswordWithEmailCodeAction(_input: {
  username: string;
  code: string;
  newPassword: string;
  confirmPassword: string;
  turnstileToken?: string;
}): Promise<SimpleActionResult> {
  void _input;
  return { ok: false, error: PASSWORD_RESET_SUPPORT_NOTICE };
}
