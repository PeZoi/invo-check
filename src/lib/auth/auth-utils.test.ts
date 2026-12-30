import { describe, expect, it } from 'vitest';
import {
  USERNAME_REGEX,
  maskEmail,
  sanitizeNextPath,
  toInternalAuthEmail,
} from './constants';
import {
  generateRecoveryCode,
  hashSecret,
  normalizeRecoveryCode,
  verifySecret,
} from './crypto';

describe('auth constants & security helpers', () => {
  it('chỉ chấp nhận username 4-20 ký tự gồm a-z, 0-9, ., _', () => {
    expect(USERNAME_REGEX.test('vuong.kd_2026')).toBe(true);
    expect(USERNAME_REGEX.test('abcd')).toBe(true);
    expect(USERNAME_REGEX.test('abc')).toBe(false);
    expect(USERNAME_REGEX.test('VuongKD')).toBe(false);
    expect(USERNAME_REGEX.test('vuong@gmail.com')).toBe(false);
    expect(USERNAME_REGEX.test('a'.repeat(21))).toBe(false);
  });

  it('ghép địa chỉ nội bộ <username>@users.invocheck.app', () => {
    expect(toInternalAuthEmail('  Nguyen.An ')).toBe('nguyen.an@users.invocheck.app');
  });

  it('chỉ chấp nhận next là đường dẫn nội bộ an toàn (chống Open Redirect)', () => {
    expect(sanitizeNextPath('/app/invoices?upload=1')).toBe('/app/invoices?upload=1');
    expect(sanitizeNextPath('/app/checkout?cycle=year')).toBe('/app/checkout?cycle=year');
    expect(sanitizeNextPath('https://evil.com')).toBe('/app');
    expect(sanitizeNextPath('//evil.com/phish')).toBe('/app');
    expect(sanitizeNextPath('/\\evil.com')).toBe('/app');
    expect(sanitizeNextPath('/sign-in?next=/app')).toBe('/app');
    expect(sanitizeNextPath(undefined)).toBe('/app');
  });

  it('che email khôi phục đúng định dạng', () => {
    expect(maskEmail('nguyen.an@gmail.com')).toBe('ng***@gmail.com');
    expect(maskEmail('ab@company.vn')).toBe('a***@company.vn');
  });

  it('sinh và xác minh mã khôi phục an toàn bằng scrypt', () => {
    const code = generateRecoveryCode();
    expect(code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

    const hash = hashSecret(normalizeRecoveryCode(code));
    expect(hash.startsWith('scrypt:')).toBe(true);
    expect(verifySecret(normalizeRecoveryCode(code), hash)).toBe(true);
    expect(verifySecret(normalizeRecoveryCode(code.toLowerCase()), hash)).toBe(true);
    expect(verifySecret('AAAA0000BBBB1111', hash)).toBe(false);
  });
});
