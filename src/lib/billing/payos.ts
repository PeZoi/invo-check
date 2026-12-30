import { PayOS } from '@payos/node';

export function isPayOsConfigured(): boolean {
  return Boolean(
    process.env.PAYOS_CLIENT_ID?.trim() &&
      process.env.PAYOS_API_KEY?.trim() &&
      process.env.PAYOS_CHECKSUM_KEY?.trim()
  );
}

/**
 * Khởi tạo PayOS SDK chỉ trên máy chủ.
 */
export function createPayOsClient(): PayOS {
  if (typeof window !== 'undefined') {
    throw new Error('Không được khởi tạo payOS client trên trình duyệt.');
  }

  const clientId = process.env.PAYOS_CLIENT_ID?.trim();
  const apiKey = process.env.PAYOS_API_KEY?.trim();
  const checksumKey = process.env.PAYOS_CHECKSUM_KEY?.trim();

  if (!clientId || !apiKey || !checksumKey) {
    throw new Error(
      'Thiếu biến môi trường PAYOS_CLIENT_ID, PAYOS_API_KEY hoặc PAYOS_CHECKSUM_KEY.'
    );
  }

  return new PayOS({
    clientId,
    apiKey,
    checksumKey,
  });
}

/**
 * Nội dung chuyển khoản tối đa 9 ký tự (mục 8), ví dụ IC100000 (8 ký tự).
 */
export function buildTransferDescription(orderCode: number): string {
  return `IC${orderCode}`.slice(0, 9);
}

export function getAppBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL.replace(/\/+$/, '')}`;
  }
  return 'http://localhost:3000';
}
