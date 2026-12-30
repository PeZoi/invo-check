import { notFound } from 'next/navigation';
import { createSupabaseServerClient, getServerAuthClaims } from '@/lib/supabase/server';

export interface AdminAuthContext {
  userId: string;
  username: string;
}

/**
 * Kiểm tra quyền quản trị ở máy chủ trực tiếp từ bảng `public.admins`
 * (qua RPC is_my_admin) dựa trên phiên đăng nhập username + mật khẩu đã xác thực bằng getClaims().
 */
export async function getAdminAuthContext(): Promise<AdminAuthContext | null> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) return null;

  const supabase = await createSupabaseServerClient();
  const [adminRes, profileRes] = await Promise.all([
    supabase.rpc('is_my_admin'),
    supabase
      .from('profiles')
      .select('username')
      .eq('id', claims.userId)
      .maybeSingle(),
  ]);

  if (adminRes.error || adminRes.data !== true) {
    return null;
  }

  return {
    userId: claims.userId,
    username: profileRes.data?.username || claims.email?.split('@')[0] || 'admin',
  };
}

/**
 * Bảo vệ mọi trang trong `/admin/*`:
 * Chưa đăng nhập hoặc không nằm trong bảng `admins` -> trả HTTP 404 (notFound).
 */
export async function requireAdminPage(): Promise<AdminAuthContext> {
  const ctx = await getAdminAuthContext();
  if (!ctx) {
    notFound();
  }
  return ctx;
}

/**
 * Bảo vệ mọi Server Action của `/admin/*`:
 * Kiểm tra quyền trực tiếp từ bảng `admins` trên máy chủ.
 */
export async function requireAdminAction(): Promise<
  { ok: true; ctx: AdminAuthContext } | { ok: false; error: string }
> {
  const ctx = await getAdminAuthContext();
  if (!ctx) {
    return { ok: false, error: 'Không có quyền quản trị.' };
  }
  return { ok: true, ctx };
}
