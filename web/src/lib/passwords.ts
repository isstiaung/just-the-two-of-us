import { createHash, timingSafeEqual } from 'node:crypto';
import type { Role } from './auth';

// Server-only (node:crypto). Kept out of lib/auth.ts, which proxy.ts imports
// and which stays free of Node-only modules.

// Compare in constant time. Hashing first gives both sides the same length,
// which timingSafeEqual needs, without revealing the real password's length.
function same(given: string, expected: string | undefined): boolean {
  if (!expected) return false;
  const a = createHash('sha256').update(given).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

// Two passwords map to two people. Both have full access — the role only
// identifies *who* is logged in.
export function verifyPassword(password: string): Role | null {
  const publisher = same(password, process.env.PUBLISHER_PASSWORD);
  const consumer = same(password, process.env.CONSUMER_PASSWORD);
  if (publisher) return 'publisher';
  if (consumer) return 'consumer';
  return null;
}
