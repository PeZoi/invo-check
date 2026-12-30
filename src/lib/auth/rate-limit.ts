import { headers } from 'next/headers';
import { sha256Hex } from './crypto';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: string | null;
}

interface BucketEntry {
  count: number;
  resetAtMs: number;
}

const memoryBuckets = new Map<string, BucketEntry>();
const MAX_BUCKETS = 5000;

function cleanupExpiredBuckets(nowMs: number) {
  if (memoryBuckets.size < MAX_BUCKETS) return;
  for (const [key, entry] of memoryBuckets.entries()) {
    if (entry.resetAtMs <= nowMs) {
      memoryBuckets.delete(key);
    }
  }
}

export async function getClientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = h.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'unknown';
}

export async function getClientIpHash(): Promise<string> {
  const ip = await getClientIp();
  return sha256Hex(`ip:${ip}`);
}

/**
 * Giới hạn tốc độ phía máy chủ (in-memory fixed window, không cần khóa service role).
 */
export async function consumeRateLimit(
  bucket: string,
  limit: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const nowMs = Date.now();
  cleanupExpiredBuckets(nowMs);

  const existing = memoryBuckets.get(bucket);
  if (!existing || existing.resetAtMs <= nowMs) {
    const resetAtMs = nowMs + windowSeconds * 1000;
    memoryBuckets.set(bucket, { count: 1, resetAtMs });
    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      resetAt: new Date(resetAtMs).toISOString(),
    };
  }

  const nextCount = existing.count + 1;
  existing.count = nextCount;
  return {
    allowed: nextCount <= limit,
    remaining: Math.max(0, limit - nextCount),
    resetAt: new Date(existing.resetAtMs).toISOString(),
  };
}
