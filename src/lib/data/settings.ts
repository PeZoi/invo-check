'use server';

import { z } from 'zod';
import type { AppSettings } from '@/types/invoice';
import type { Database } from '@/types/database';
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
  getServerAuthClaims,
} from '@/lib/supabase/server';
import { getPublicRuntimeConfig } from '@/lib/config/public-config';
import {
  AUTH_CODE_TTL_MS,
  maskEmail,
  toInternalAuthEmail,
} from '@/lib/auth/constants';
import { generateSixDigitCode, sha256Hex } from '@/lib/auth/crypto';
import { sendAuthCodeEmail } from '@/lib/auth/mailer';
import { mapDatabaseError, mapProfileRowToSettings } from './mappers';
import type { DataActionResult } from './types';

const updateSettingsSchema = z.object({
  defaultOwnerNames: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
  preferredOwnerColumn: z.string().trim().min(1).max(120).optional(),
  amountCompareMode: z.enum(['after_vat', 'before_vat']).optional(),
  amountTolerance: z.number().int().min(0).max(1_000_000_000).optional(),
  checkAmountMismatch: z.boolean().optional(),
});

const updateRecoveryEmailSchema = z.object({
  currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại để xác nhận.'),
  newEmail: z
    .string()
    .trim()
    .transform((v) => v.toLowerCase())
    .refine(
      (v) => v === '' || z.email().safeParse(v).success,
      'Địa chỉ email không đúng định dạng.'
    ),
});

const deleteAllDataSchema = z.object({
  confirmText: z.string().trim(),
});

const deleteAccountSchema = z.object({
  currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại.'),
  confirmText: z.string().trim(),
});

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại.'),
    newPassword: z
      .string()
      .min(8, 'Mật khẩu mới cần tối thiểu 8 ký tự.')
      .max(128, 'Mật khẩu mới tối đa 128 ký tự.'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Mật khẩu nhập lại chưa khớp.',
  })
  .refine((d) => d.newPassword !== d.currentPassword, {
    path: ['newPassword'],
    message: 'Mật khẩu mới cần khác mật khẩu hiện tại.',
  });

async function verifyCurrentUserPassword(
  userId: string,
  password: string
): Promise<{ ok: boolean; username: string | null }> {
  const supabase = await createSupabaseServerClient();
  const { data: profile } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', userId)
    .maybeSingle();

  if (!profile?.username) return { ok: false, username: null };

  const { error } = await supabase.auth.signInWithPassword({
    email: toInternalAuthEmail(profile.username),
    password,
  });

  return { ok: !error, username: profile.username };
}

export async function updateSettingsAction(
  patch: Partial<AppSettings>
): Promise<DataActionResult<{ settings: AppSettings }>> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    return {
      ok: false,
      code: 'UNAUTHENTICATED',
      error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    };
  }

  const parsed = updateSettingsSchema.safeParse(patch);
  if (!parsed.success) {
    return {
      ok: false,
      code: 'VALIDATION',
      error: 'Cấu hình đối chiếu không hợp lệ.',
    };
  }

  const d = parsed.data;
  const dbPatch: Database['public']['Tables']['profiles']['Update'] = {};
  if (d.defaultOwnerNames !== undefined) dbPatch.owner_names = d.defaultOwnerNames;
  if (d.preferredOwnerColumn !== undefined) dbPatch.owner_column = d.preferredOwnerColumn;
  if (d.amountCompareMode !== undefined) dbPatch.compare_basis = d.amountCompareMode;
  if (d.amountTolerance !== undefined) dbPatch.tolerance = d.amountTolerance;
  if (d.checkAmountMismatch !== undefined) dbPatch.check_amount = d.checkAmountMismatch;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('profiles')
    .update(dbPatch)
    .eq('id', claims.userId)
    .select('*')
    .single();

  if (error || !data) {
    const mapped = mapDatabaseError(error);
    return { ok: false, code: mapped.code, error: mapped.error };
  }

  return {
    ok: true,
    data: { settings: mapProfileRowToSettings(data) },
  };
}

export async function recordBackupTimestampAction(): Promise<
  DataActionResult<{ lastBackupAt: string }>
> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    return {
      ok: false,
      code: 'UNAUTHENTICATED',
      error: 'Phiên đăng nhập đã hết hạn.',
    };
  }

  const nowIso = new Date().toISOString();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from('profiles')
    .update({ last_backup_at: nowIso })
    .eq('id', claims.userId);

  if (error) {
    const mapped = mapDatabaseError(error);
    return { ok: false, code: mapped.code, error: mapped.error };
  }

  return { ok: true, data: { lastBackupAt: nowIso } };
}

export async function acceptLatestTermsAction(): Promise<
  DataActionResult<{ termsVersion: string; consentedAt: string }>
> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    return {
      ok: false,
      code: 'UNAUTHENTICATED',
      error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    };
  }

  const runtimeConfig = await getPublicRuntimeConfig();
  const termsVersion = runtimeConfig.settings.currentTermsVersion;
  const consentedAt = new Date().toISOString();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from('profiles')
    .update({
      terms_version: termsVersion,
      consented_at: consentedAt,
    })
    .eq('id', claims.userId);

  if (error) {
    const mapped = mapDatabaseError(error);
    return { ok: false, code: mapped.code, error: mapped.error };
  }

  return {
    ok: true,
    data: { termsVersion, consentedAt },
  };
}

/**
 * Thêm, đổi hoặc xoá email khôi phục trong Cài đặt (bắt buộc nhập lại mật khẩu — mục 14).
 */
export async function updateRecoveryEmailAction(input: {
  currentPassword: string;
  newEmail: string;
}): Promise<
  DataActionResult<{
    recoveryEmail: { masked: string; verified: boolean } | null;
    emailSent: boolean;
    message: string;
  }>
> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    return {
      ok: false,
      code: 'UNAUTHENTICATED',
      error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    };
  }

  const parsed = updateRecoveryEmailSchema.safeParse(input);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    return {
      ok: false,
      code: 'VALIDATION',
      error:
        Object.values(flat.fieldErrors).flat()[0] || 'Thông tin email khôi phục không hợp lệ.',
    };
  }

  const verified = await verifyCurrentUserPassword(
    claims.userId,
    parsed.data.currentPassword
  );
  if (!verified.ok || !verified.username) {
    return {
      ok: false,
      code: 'VALIDATION',
      error: 'Mật khẩu hiện tại chưa chính xác.',
    };
  }

  const supabase = await createSupabaseServerClient();

  // Xoá email khôi phục
  if (!parsed.data.newEmail) {
    const { error } = await supabase.rpc('upsert_my_recovery_email', {
      p_email: '',
      p_code_sha256: '',
      p_expires_at: new Date().toISOString(),
    });
    if (error) {
      const mapped = mapDatabaseError(error);
      return { ok: false, code: mapped.code, error: mapped.error };
    }

    return {
      ok: true,
      data: {
        recoveryEmail: null,
        emailSent: false,
        message: 'Đã gỡ email khôi phục khỏi tài khoản.',
      },
    };
  }

  // Thêm hoặc đổi email khôi phục -> reset verified_at và gửi mã 6 số
  const code = generateSixDigitCode();
  const codeSha256 = sha256Hex(`${claims.userId}:verify_email:${code}`);
  const expiresAt = new Date(Date.now() + AUTH_CODE_TTL_MS).toISOString();

  const { error } = await supabase.rpc('upsert_my_recovery_email', {
    p_email: parsed.data.newEmail,
    p_code_sha256: codeSha256,
    p_expires_at: expiresAt,
  });

  if (error) {
    const mapped = mapDatabaseError(error);
    return { ok: false, code: mapped.code, error: mapped.error };
  }

  const mailResult = await sendAuthCodeEmail({
    userId: claims.userId,
    toEmail: parsed.data.newEmail,
    username: verified.username,
    code,
    purpose: 'verify_email',
  });

  const masked = maskEmail(parsed.data.newEmail);
  return {
    ok: true,
    data: {
      recoveryEmail: { masked, verified: false },
      emailSent: mailResult.sent,
      message: mailResult.sent
        ? `Đã lưu ${masked} và gửi mã xác minh 6 số (hạn 15 phút).`
        : `Đã lưu ${masked}, nhưng chưa thể gửi thư lúc này. Bạn có thể bấm "Gửi lại mã" sau.`,
    },
  };
}

/**
 * Xoá toàn bộ dữ liệu nghiệp vụ (hoá đơn & lịch sử đối chiếu) trên máy chủ.
 * KHÔNG làm reset bộ đếm hạn mức Free (usage_counters, invoice_claims).
 */
export async function deleteAllBusinessDataAction(input: {
  confirmText: string;
}): Promise<DataActionResult<{ deleted: true }>> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    return {
      ok: false,
      code: 'UNAUTHENTICATED',
      error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    };
  }

  const parsed = deleteAllDataSchema.safeParse(input);
  if (!parsed.success || parsed.data.confirmText.toUpperCase() !== 'XOA') {
    return {
      ok: false,
      code: 'VALIDATION',
      error: 'Vui lòng nhập chính xác chữ "XOA" để xác nhận.',
    };
  }

  const supabase = await createSupabaseServerClient();
  const [invErr, recErr] = await Promise.all([
    supabase.from('invoices').delete().eq('user_id', claims.userId),
    supabase.from('reconciliations').delete().eq('user_id', claims.userId),
  ]);

  if (invErr.error || recErr.error) {
    const mapped = mapDatabaseError(invErr.error || recErr.error);
    return { ok: false, code: mapped.code, error: mapped.error };
  }

  return { ok: true, data: { deleted: true } };
}

/**
 * Xoá dữ liệu tài khoản và đăng xuất (chế độ Publishable key — giữ nguyên suất thiết bị
 * device_accounts và dấu hoá đơn đã dùng invoice_claims).
 */
export async function deleteAccountAction(input: {
  currentPassword: string;
  confirmText: string;
}): Promise<DataActionResult<{ deleted: true }>> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    return {
      ok: false,
      code: 'UNAUTHENTICATED',
      error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    };
  }

  const parsed = deleteAccountSchema.safeParse(input);
  if (!parsed.success || parsed.data.confirmText.toUpperCase() !== 'XOA') {
    return {
      ok: false,
      code: 'VALIDATION',
      error: 'Vui lòng nhập mật khẩu và gõ chính xác "XOA" để xác nhận.',
    };
  }

  const verified = await verifyCurrentUserPassword(
    claims.userId,
    parsed.data.currentPassword
  );
  if (!verified.ok) {
    return {
      ok: false,
      code: 'VALIDATION',
      error: 'Mật khẩu hiện tại chưa chính xác.',
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc('delete_my_account_data');
  if (error) {
    return {
      ok: false,
      code: 'UNKNOWN',
      error: 'Không thể xoá dữ liệu tài khoản lúc này. Vui lòng thử lại hoặc gửi yêu cầu hỗ trợ.',
    };
  }

  // Nếu máy chủ có cấu hình SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY thì xoá luôn tài khoản đăng nhập
  const adminClient = createSupabaseAdminClient();
  if (adminClient) {
    await adminClient.auth.admin.deleteUser(claims.userId).catch(() => undefined);
  }

  await supabase.auth.signOut();

  return { ok: true, data: { deleted: true } };
}

/**
 * Đổi mật khẩu trực tiếp khi đã đăng nhập (chỉ cần mật khẩu hiện tại + mật khẩu mới).
 * Chạy bằng Publishable Key (supabase.auth.updateUser), không cần service role key.
 */
export async function changeMyPasswordAction(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<DataActionResult<{ message: string }>> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    return {
      ok: false,
      code: 'UNAUTHENTICATED',
      error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    };
  }

  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    return {
      ok: false,
      code: 'VALIDATION',
      error:
        flat.formErrors[0] ||
        Object.values(flat.fieldErrors).flat()[0] ||
        'Thông tin đổi mật khẩu chưa hợp lệ.',
    };
  }

  const verified = await verifyCurrentUserPassword(
    claims.userId,
    parsed.data.currentPassword
  );
  if (!verified.ok) {
    return {
      ok: false,
      code: 'VALIDATION',
      error: 'Mật khẩu hiện tại chưa chính xác.',
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.newPassword,
  });

  if (error) {
    return {
      ok: false,
      code: 'UNKNOWN',
      error: 'Không thể cập nhật mật khẩu lúc này. Vui lòng thử lại.',
    };
  }

  return {
    ok: true,
    data: { message: 'Đã đổi mật khẩu thành công.' },
  };
}
