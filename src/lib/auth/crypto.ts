import crypto from 'node:crypto';

// Bộ ký tự không gây nhầm lẫn (bỏ 0/O, 1/I/L)
const RECOVERY_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/**
 * Sinh mã khôi phục 16 ký tự chia thành 4 nhóm 4 ký tự (VD: K7M9-P4X2-R8V3-W6N5).
 * Entropy ~ 16 * log2(31) ≈ 79.3 bit.
 */
export function generateRecoveryCode(): string {
  const bytes = crypto.randomBytes(16);
  const chars: string[] = [];
  for (let i = 0; i < 16; i++) {
    chars.push(RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length]);
  }
  return `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}-${chars.slice(12, 16).join('')}`;
}

export function normalizeRecoveryCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Sinh mã xác minh 6 chữ số an toàn bằng crypto.randomInt.
 */
export function generateSixDigitCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

/**
 * Băm bí mật (mã khôi phục, mã 6 số) bằng scrypt + salt ngẫu nhiên.
 */
export function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 32).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

/**
 * So khớp an toàn theo thời gian hằng (timingSafeEqual).
 */
export function verifySecret(secret: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, hexDigest] = parts;
  if (!salt || !hexDigest) return false;
  try {
    const derived = crypto.scryptSync(secret, salt, 32);
    const expected = Buffer.from(hexDigest, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}
