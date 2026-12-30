import { createBrowserClient } from '@supabase/ssr';
import type { Database } from '@/types/database';

function getSupabasePublicEnv() {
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
 * Tạo Supabase client dùng trong Client Component.
 * Chỉ dùng cho các thao tác phía trình duyệt cần thiết (ví dụ đăng xuất/trạng thái phiên);
 * mọi truy vấn dữ liệu nghiệp vụ phải đi qua src/lib/data/ ở máy chủ.
 */
export function createSupabaseBrowserClient() {
  const { url, key } = getSupabasePublicEnv();
  return createBrowserClient<Database>(url, key);
}
