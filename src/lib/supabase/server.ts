import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import type { Database } from '@/types/database';

function getSupabaseServerEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error(
      'Thiếu biến môi trường NEXT_PUBLIC_SUPABASE_URL hoặc NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.'
    );
  }
  return { url, key };
}

/**
 * Tạo Supabase Server Client theo đúng mẫu getAll/setAll của @supabase/ssr.
 * Dùng trong Server Components, Server Actions và Route Handlers.
 */
export async function createSupabaseServerClient() {
  const { url, key } = getSupabaseServerEnv();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Được gọi từ Server Component (chỉ đọc cookie); middleware sẽ lo làm mới phiên.
        }
      },
    },
  });
}

export interface VerifiedAuthClaims {
  userId: string;
  email: string | null;
  role: string | null;
}

/**
 * Xác thực người dùng ở máy chủ bằng getClaims() (KHÔNG tin getSession()).
 * Trả về null nếu chưa đăng nhập hoặc token không hợp lệ.
 */
export async function getServerAuthClaims(): Promise<VerifiedAuthClaims | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();

  if (error || !data?.claims?.sub) {
    return null;
  }

  return {
    userId: data.claims.sub,
    email: typeof data.claims.email === 'string' ? data.claims.email : null,
    role: typeof data.claims.role === 'string' ? data.claims.role : null,
  };
}

/**
 * Supabase Admin Client (chỉ chạy ở máy chủ, dùng cho tác vụ Auth đặc quyền như đặt lại mật khẩu).
 * Trả về null nếu chưa cấu hình SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SECRET_KEY.
 */
export function createSupabaseAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const secretKey =
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !secretKey) {
    return null;
  }

  return createClient<Database>(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
