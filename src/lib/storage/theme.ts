'use client';

export type AppTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'invocheck:ui:theme';

export function loadTheme(): AppTheme {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function applyTheme(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage
  }
  window.dispatchEvent(new CustomEvent('invocheck:theme-updated', { detail: theme }));
}
