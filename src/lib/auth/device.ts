import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { sha256Hex } from './crypto';

const DEVICE_COOKIE_NAME = 'invocheck_dev';
const DEVICE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365 * 2; // 2 năm

function getCookieSecret(): string {
  const secret = process.env.DEVICE_COOKIE_SECRET?.trim();
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Thiếu biến môi trường DEVICE_COOKIE_SECRET (>= 16 ký tự).');
  }
  return 'invocheck-local-dev-cookie-secret-change-in-prod';
}

function signDeviceId(deviceId: string): string {
  const sig = crypto
    .createHmac('sha256', getCookieSecret())
    .update(deviceId, 'utf8')
    .digest('base64url');
  return `${deviceId}.${sig}`;
}

function verifySignedDeviceCookie(raw: string | undefined): string | null {
  if (!raw) return null;
  const dotIdx = raw.lastIndexOf('.');
  if (dotIdx <= 0) return null;
  const deviceId = raw.slice(0, dotIdx);
  const providedSig = raw.slice(dotIdx + 1);
  if (!/^[a-f0-9-]{36}$/i.test(deviceId) || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getCookieSecret())
    .update(deviceId, 'utf8')
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  return deviceId;
}

/**
 * Đọc cookie thiết bị httpOnly đã ký HMAC; nếu chưa có hoặc chữ ký không hợp lệ
 * thì tạo mới, ghi cookie và trả về SHA-256 hash của mã thiết bị.
 */
export async function getOrCreateDeviceCookieHash(): Promise<string> {
  const cookieStore = await cookies();
  const existing = verifySignedDeviceCookie(cookieStore.get(DEVICE_COOKIE_NAME)?.value);

  if (existing) {
    return sha256Hex(`dev:${existing}`);
  }

  const newDeviceId = crypto.randomUUID();
  const signed = signDeviceId(newDeviceId);

  try {
    cookieStore.set(DEVICE_COOKIE_NAME, signed, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: DEVICE_COOKIE_MAX_AGE,
    });
  } catch {
    // Trong trường hợp gọi từ ngữ cảnh chỉ đọc cookie
  }

  return sha256Hex(`dev:${newDeviceId}`);
}
