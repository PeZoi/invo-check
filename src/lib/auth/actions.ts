'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
  getServerAuthClaims,
} from '@/lib/supabase/server';
import { getPublicRuntimeConfig } from '@/lib/config/public-config';
import { recordSecurityEventSafe } from '@/lib/config/security-log';
import {
  AUTH_CODE_MAX_ATTEMPTS,
  AUTH_CODE_TTL_MS,
  USERNAME_REGEX,
  maskEmail,
  sanitizeNextPath,
  toInternalAuthEmail,
} from './constants';
import {
  generateSixDigitCode,
  hashSecret,
  sha256Hex,
  verifySecret,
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
  const runtimeConfig = await getPublicRuntimeConfig();
  if (runtimeConfig.settings.maintenanceMode.enabled) {
    return {
      ok: false,
      error:
        runtimeConfig.settings.maintenanceMode.message ||
        'Hệ thống đang bảo trì. Vui lòng thử lại sau ít phút.',
    };
  }
  if (!runtimeConfig.settings.allowSignups) {
    return {
      ok: false,
      error: 'Hệ thống hiện tạm ngừng tiếp nhận đăng ký tài khoản mới.',
    };
  }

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
        terms_version: runtimeConfig.settings.currentTermsVersion,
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
    void recordSecurityEventSafe('signin_failed', username, {
      ip_hash: ipHash.slice(0, 16),
    });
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
// 5. Quên mật khẩu qua mã 6 số gửi tới email khôi phục đã xác minh
// ============================================================================

const PASSWORD_RESET_UNCONFIGURED_NOTICE =
  'Tính năng tự đặt lại mật khẩu qua email đang tạm bảo trì. Vui lòng gửi yêu cầu tại Trung tâm hỗ trợ (/support) kèm tên đăng nhập để được hỗ trợ ngay.';

const NEUTRAL_RESET_SENT_MESSAGE =
  'Nếu tài khoản có email khôi phục đã xác minh, mã 6 số đã được gửi tới hộp thư của bạn (hiệu lực 15 phút). Hãy kiểm tra cả thư mục Spam.';

const resetConfirmSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập username.')
      .transform((v) => v.toLowerCase()),
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Mã xác minh gồm đúng 6 chữ số.'),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
    turnstileToken: z.string().optional().default(''),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Mật khẩu nhập lại chưa khớp.',
  });

function getResetRpcServerSecret(): string {
  return (
    process.env.AUTH_RESET_SECRET?.trim() ||
    process.env.PAYOS_CHECKSUM_KEY?.trim() ||
    ''
  );
}

export async function requestPasswordResetEmailAction(input: {
  username: string;
  turnstileToken?: string;
}): Promise<SimpleActionResult> {
  const adminClient = createSupabaseAdminClient();
  const serverSecret = getResetRpcServerSecret();
  if (!adminClient && !serverSecret) {
    console.error(
      '[InvoCheck] Chưa cấu hình SUPABASE_SECRET_KEY lẫn PAYOS_CHECKSUM_KEY/AUTH_RESET_SECRET cho /reset-password.'
    );
    return { ok: false, error: PASSWORD_RESET_UNCONFIGURED_NOTICE };
  }

  const username = input.username?.trim().toLowerCase() || '';
  if (!username) {
    return { ok: false, error: 'Vui lòng nhập username tài khoản cần khôi phục.' };
  }

  const [clientIp, ipHash] = await Promise.all([getClientIp(), getClientIpHash()]);
  const turnstile = await verifyTurnstileToken(input.turnstileToken, clientIp);
  if (!turnstile.ok) {
    return { ok: false, error: turnstile.errorMessage || 'Xác minh bảo mật thất bại.' };
  }

  const [ipRate, userRate] = await Promise.all([
    consumeRateLimit(`reset:req:ip:${ipHash}`, 20, 3600),
    consumeRateLimit(`reset:req:user:${username}`, 5, 3600),
  ]);
  if (!ipRate.allowed || !userRate.allowed) {
    return {
      ok: false,
      error: 'Bạn đã yêu cầu gửi mã quá nhiều lần trong giờ qua. Vui lòng thử lại sau.',
    };
  }

  const code = generateSixDigitCode();
  const expiresAt = new Date(Date.now() + AUTH_CODE_TTL_MS).toISOString();

  let targetUserId: string | null = null;
  let targetUsername: string | null = null;
  let targetEmail: string | null = null;

  if (adminClient) {
    const { data: profile } = await adminClient
      .from('profiles')
      .select('id, username')
      .eq('username', username)
      .maybeSingle();

    if (!profile?.id) {
      return { ok: true, message: NEUTRAL_RESET_SENT_MESSAGE };
    }

    const { data: recEmail } = await adminClient
      .from('recovery_emails')
      .select('email, verified_at')
      .eq('user_id', profile.id)
      .maybeSingle();

    if (!recEmail?.email || !recEmail.verified_at) {
      return { ok: true, message: NEUTRAL_RESET_SENT_MESSAGE };
    }

    const codeHash = hashSecret(code);
    await adminClient.from('auth_codes').upsert(
      {
        user_id: profile.id,
        purpose: 'reset_password',
        code_hash: codeHash,
        expires_at: expiresAt,
        attempts: 0,
      },
      { onConflict: 'user_id,purpose' }
    );

    targetUserId = profile.id;
    targetUsername = profile.username;
    targetEmail = recEmail.email;
  } else {
    // Chế độ Publishable Key (không cần SUPABASE_SECRET_KEY)
    const supabase = await createSupabaseServerClient();
    const { data: rows, error: rpcErr } = await supabase.rpc(
      'issue_password_reset_code_by_username',
      {
        p_username: username,
        p_code: code,
        p_expires_at: expiresAt,
        p_server_secret: serverSecret,
      }
    );

    if (rpcErr) {
      console.error('[InvoCheck] issue_password_reset_code_by_username lỗi:', rpcErr.message);
      return { ok: false, error: PASSWORD_RESET_UNCONFIGURED_NOTICE };
    }

    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row?.user_id || !row.email) {
      return { ok: true, message: NEUTRAL_RESET_SENT_MESSAGE };
    }

    targetUserId = row.user_id;
    targetUsername = row.username || username;
    targetEmail = row.email;
  }

  const mailRes = await sendAuthCodeEmail({
    userId: targetUserId,
    toEmail: targetEmail,
    username: targetUsername,
    code,
    purpose: 'reset_password',
  });

  if (!mailRes.sent) {
    if (mailRes.reason === 'smtp_unconfigured') {
      console.error(
        '[InvoCheck] Thiếu GMAIL_SMTP_USER hoặc GMAIL_SMTP_APP_PASSWORD khi gửi email khôi phục.'
      );
      return {
        ok: false,
        error:
          'Hệ thống gửi email xác minh đang tạm bảo trì. Vui lòng thử lại sau hoặc gửi yêu cầu tại /support.',
      };
    }
    if (mailRes.reason === 'rate_limited') {
      return {
        ok: false,
        error: 'Tài khoản đã vượt giới hạn gửi email xác minh trong giờ này. Vui lòng thử lại sau.',
      };
    }
    return {
      ok: false,
      error: 'Không thể gửi email chứa mã xác minh lúc này. Vui lòng thử lại sau.',
    };
  }

  return { ok: true, message: NEUTRAL_RESET_SENT_MESSAGE };
}

export async function verifyPasswordResetCodeAction(input: {
  username: string;
  code: string;
  turnstileToken?: string;
}): Promise<SimpleActionResult> {
  const adminClient = createSupabaseAdminClient();
  const serverSecret = getResetRpcServerSecret();
  if (!adminClient && !serverSecret) {
    return { ok: false, error: PASSWORD_RESET_UNCONFIGURED_NOTICE };
  }

  const username = input.username?.trim().toLowerCase() || '';
  const code = input.code?.trim() || '';
  if (!username) {
    return { ok: false, error: 'Thiếu username tài khoản.' };
  }
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, error: 'Mã xác minh gồm đúng 6 chữ số.' };
  }

  const [clientIp, ipHash] = await Promise.all([getClientIp(), getClientIpHash()]);
  const turnstile = await verifyTurnstileToken(input.turnstileToken, clientIp);
  if (!turnstile.ok) {
    return { ok: false, error: turnstile.errorMessage || 'Xác minh bảo mật thất bại.' };
  }

  const ipRate = await consumeRateLimit(`reset:verify:ip:${ipHash}`, 30, 900);
  if (!ipRate.allowed) {
    return { ok: false, error: 'Thử quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.' };
  }

  if (adminClient) {
    const { data: profile } = await adminClient
      .from('profiles')
      .select('id')
      .eq('username', username)
      .maybeSingle();

    if (!profile?.id) {
      return { ok: false, error: 'Mã xác minh không hợp lệ hoặc đã hết hạn.' };
    }

    const { data: codeRow } = await adminClient
      .from('auth_codes')
      .select('*')
      .eq('user_id', profile.id)
      .eq('purpose', 'reset_password')
      .maybeSingle();

    if (!codeRow) {
      return { ok: false, error: 'Không có mã đặt lại mật khẩu đang hoạt động. Hãy yêu cầu gửi lại.' };
    }
    if (new Date(codeRow.expires_at).getTime() < Date.now()) {
      await adminClient
        .from('auth_codes')
        .delete()
        .eq('user_id', profile.id)
        .eq('purpose', 'reset_password');
      return { ok: false, error: 'Mã xác minh đã hết hạn (quá 15 phút). Hãy yêu cầu gửi mã mới.' };
    }
    if (codeRow.attempts >= AUTH_CODE_MAX_ATTEMPTS) {
      await adminClient
        .from('auth_codes')
        .delete()
        .eq('user_id', profile.id)
        .eq('purpose', 'reset_password');
      return { ok: false, error: 'Bạn đã nhập sai quá 5 lần. Hãy yêu cầu gửi mã mới.' };
    }
    if (!verifySecret(code, codeRow.code_hash)) {
      const nextAttempts = codeRow.attempts + 1;
      if (nextAttempts >= AUTH_CODE_MAX_ATTEMPTS) {
        await adminClient
          .from('auth_codes')
          .delete()
          .eq('user_id', profile.id)
          .eq('purpose', 'reset_password');
        return { ok: false, error: 'Bạn đã nhập sai quá 5 lần. Hãy yêu cầu gửi mã mới.' };
      }
      await adminClient
        .from('auth_codes')
        .update({ attempts: nextAttempts })
        .eq('user_id', profile.id)
        .eq('purpose', 'reset_password');
      return {
        ok: false,
        error: `Mã xác minh chưa đúng (còn ${AUTH_CODE_MAX_ATTEMPTS - nextAttempts} lần thử).`,
      };
    }

    return { ok: true, message: 'Mã xác minh hợp lệ. Hãy đặt mật khẩu mới cho tài khoản.' };
  }

  const supabase = await createSupabaseServerClient();
  const { data: rows, error: rpcErr } = await supabase.rpc(
    'verify_password_reset_code_by_username',
    {
      p_username: username,
      p_code: code,
      p_server_secret: serverSecret,
    }
  );

  if (rpcErr || !Array.isArray(rows) || rows.length === 0) {
    console.error('[InvoCheck] verify_password_reset_code_by_username lỗi:', rpcErr?.message);
    return {
      ok: false,
      error: 'Không thể xác minh mã lúc này. Vui lòng thử lại sau.',
    };
  }

  const row = rows[0];
  if (row.status === 'ok') {
    return { ok: true, message: 'Mã xác minh hợp lệ. Hãy đặt mật khẩu mới cho tài khoản.' };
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

  return { ok: false, error: 'Mã xác minh không hợp lệ hoặc đã hết hạn.' };
}

export async function resetPasswordWithEmailCodeAction(input: {
  username: string;
  code: string;
  newPassword: string;
  confirmPassword: string;
  turnstileToken?: string;
}): Promise<SimpleActionResult> {
  const adminClient = createSupabaseAdminClient();
  const serverSecret = getResetRpcServerSecret();
  if (!adminClient && !serverSecret) {
    console.error(
      '[InvoCheck] Chưa cấu hình SUPABASE_SECRET_KEY lẫn PAYOS_CHECKSUM_KEY/AUTH_RESET_SECRET cho /reset-password.'
    );
    return { ok: false, error: PASSWORD_RESET_UNCONFIGURED_NOTICE };
  }

  const parsed = resetConfirmSchema.safeParse(input);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    return {
      ok: false,
      error:
        flat.formErrors[0] ||
        Object.values(flat.fieldErrors).flat()[0] ||
        'Thông tin đặt lại mật khẩu chưa hợp lệ.',
    };
  }

  const { username, code, newPassword } = parsed.data;
  const ipHash = await getClientIpHash();

  const ipRate = await consumeRateLimit(`reset:confirm:ip:${ipHash}`, 30, 900);
  if (!ipRate.allowed) {
    return { ok: false, error: 'Thử quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.' };
  }

  if (adminClient) {
    const { data: profile } = await adminClient
      .from('profiles')
      .select('id, username')
      .eq('username', username)
      .maybeSingle();

    if (!profile?.id) {
      return { ok: false, error: 'Mã xác minh không hợp lệ hoặc đã hết hạn.' };
    }

    const { data: codeRow } = await adminClient
      .from('auth_codes')
      .select('*')
      .eq('user_id', profile.id)
      .eq('purpose', 'reset_password')
      .maybeSingle();

    if (!codeRow) {
      return { ok: false, error: 'Không có mã đặt lại mật khẩu đang hoạt động. Hãy yêu cầu gửi lại.' };
    }

    if (new Date(codeRow.expires_at).getTime() < Date.now()) {
      await adminClient
        .from('auth_codes')
        .delete()
        .eq('user_id', profile.id)
        .eq('purpose', 'reset_password');
      return { ok: false, error: 'Mã xác minh đã hết hạn (quá 15 phút). Hãy yêu cầu gửi mã mới.' };
    }

    if (codeRow.attempts >= AUTH_CODE_MAX_ATTEMPTS) {
      await adminClient
        .from('auth_codes')
        .delete()
        .eq('user_id', profile.id)
        .eq('purpose', 'reset_password');
      return { ok: false, error: 'Bạn đã nhập sai quá 5 lần. Hãy yêu cầu gửi mã mới.' };
    }

    if (!verifySecret(code, codeRow.code_hash)) {
      const nextAttempts = codeRow.attempts + 1;
      if (nextAttempts >= AUTH_CODE_MAX_ATTEMPTS) {
        await adminClient
          .from('auth_codes')
          .delete()
          .eq('user_id', profile.id)
          .eq('purpose', 'reset_password');
        return { ok: false, error: 'Bạn đã nhập sai quá 5 lần. Hãy yêu cầu gửi mã mới.' };
      }
      await adminClient
        .from('auth_codes')
        .update({ attempts: nextAttempts })
        .eq('user_id', profile.id)
        .eq('purpose', 'reset_password');
      return {
        ok: false,
        error: `Mã xác minh chưa đúng (còn ${AUTH_CODE_MAX_ATTEMPTS - nextAttempts} lần thử).`,
      };
    }

    const { error: updateErr } = await adminClient.auth.admin.updateUserById(
      profile.id,
      { password: newPassword }
    );

    if (updateErr) {
      return {
        ok: false,
        error: 'Không thể cập nhật mật khẩu mới lúc này. Vui lòng thử lại.',
      };
    }

    await adminClient
      .from('auth_codes')
      .delete()
      .eq('user_id', profile.id)
      .eq('purpose', 'reset_password');

    return {
      ok: true,
      message: 'Mật khẩu của bạn đã được cập nhật. Bạn có thể đăng nhập ngay bằng mật khẩu mới.',
    };
  }

  // Chế độ Publishable Key (không cần SUPABASE_SECRET_KEY)
  const supabase = await createSupabaseServerClient();
  const { data: rows, error: rpcErr } = await supabase.rpc(
    'confirm_password_reset_by_username',
    {
      p_username: username,
      p_code: code,
      p_new_password: newPassword,
      p_server_secret: serverSecret,
    }
  );

  if (rpcErr || !Array.isArray(rows) || rows.length === 0) {
    console.error('[InvoCheck] confirm_password_reset_by_username lỗi:', rpcErr?.message);
    return {
      ok: false,
      error: 'Không thể đặt lại mật khẩu lúc này. Vui lòng thử lại sau.',
    };
  }

  const row = rows[0];
  if (row.status === 'ok') {
    return {
      ok: true,
      message: 'Mật khẩu của bạn đã được cập nhật. Bạn có thể đăng nhập ngay bằng mật khẩu mới.',
    };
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

  return { ok: false, error: 'Mã xác minh không hợp lệ hoặc đã hết hạn.' };
}
