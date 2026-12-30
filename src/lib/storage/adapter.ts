/**
 * Các key dữ liệu nghiệp vụ cũ từng lưu trong trình duyệt.
 * Ứng dụng tự động dọn sạch khi người dùng mở app, chỉ giữ tuỳ chọn giao diện
 * (invocheck:ui:theme & invocheck:ui:sidebarCollapsed).
 */
export const LEGACY_STORAGE_KEYS = {
  invoices: 'invocheck:v1:invoices',
  settings: 'invocheck:v1:settings',
  reconciliations: 'invocheck:v1:reconciliations',
  lastBackupAt: 'invocheck:v1:lastBackupAt',
  visited: 'invocheck:v1:visited',
} as const;

function getCurrentSupabaseProjectRef(): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const match = url.match(/^https?:\/\/([a-z0-9-]+)\.supabase\.co/i);
  return match ? match[1].toLowerCase() : null;
}

/**
 * Dọn các cookie Supabase còn sót từ project khác trên cùng localhost
 * hoặc cookie -code-verifier bị kẹt (nguyên nhân gây lỗi HTTP 431 Header Too Large).
 */
export function clearForeignSupabaseCookies(): void {
  if (typeof document === 'undefined' || !document.cookie) return;
  const currentRef = getCurrentSupabaseProjectRef();
  const currentPrefix = currentRef ? `sb-${currentRef}-` : null;

  for (const raw of document.cookie.split(';')) {
    const eqIdx = raw.indexOf('=');
    const name = (eqIdx >= 0 ? raw.slice(0, eqIdx) : raw).trim();
    if (!name.startsWith('sb-')) continue;

    const isForeignProject = currentPrefix ? !name.startsWith(currentPrefix) : false;
    const isStaleFlowVerifier = name.includes('-code-verifier');
    if (isForeignProject || isStaleFlowVerifier) {
      document.cookie = `${name}=; Max-Age=0; path=/`;
    }
  }
}

/**
 * Xoá toàn bộ dữ liệu nghiệp vụ cũ khỏi localStorage, IndexedDB
 * và dọn cookie Supabase rác từ các project khác trên cùng localhost.
 */
export async function clearLegacyBrowserData(): Promise<void> {
  clearForeignSupabaseCookies();

  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      window.localStorage.removeItem(LEGACY_STORAGE_KEYS.invoices);
      window.localStorage.removeItem(LEGACY_STORAGE_KEYS.settings);
      window.localStorage.removeItem(LEGACY_STORAGE_KEYS.reconciliations);
      window.localStorage.removeItem(LEGACY_STORAGE_KEYS.lastBackupAt);
      window.localStorage.removeItem(LEGACY_STORAGE_KEYS.visited);
    } catch {
      // Bỏ qua nếu trình duyệt chặn localStorage
    }
  }

  if (typeof window !== 'undefined' && 'indexedDB' in window) {
    await new Promise<void>((resolve) => {
      try {
        const req = window.indexedDB.deleteDatabase('invocheck-pdf-previews');
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}
