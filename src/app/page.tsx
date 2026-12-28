'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { hasVisitedBefore, markVisited } from '@/lib/storage/adapter';

/**
 * Trang điều phối ở "/":
 * - Lần đầu truy cập: đánh dấu đã ghé và chuyển sang "/landing".
 * - Đã từng vào trước đó (hoặc đã có dữ liệu lưu cục bộ): chuyển thẳng sang "/dashboard".
 */
export default function RootEntryPage() {
  const router = useRouter();

  useEffect(() => {
    if (hasVisitedBefore()) {
      router.replace('/dashboard');
    } else {
      markVisited();
      router.replace('/landing');
    }
  }, [router]);

  return (
    <div className="min-h-screen bg-paper flex items-center justify-center p-6">
      <div className="text-[13px] text-muted">Đang mở InvoCheck...</div>
    </div>
  );
}
