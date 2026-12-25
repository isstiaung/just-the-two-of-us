import { queryD1 } from './d1';

// Slows password guessing to a stop. Counts live in D1 (login_attempts), not
// in memory, because the app runs in short-lived Workers that don't share it.
//
//  - Per address: 10 failures within 15 minutes locks that IP out until the
//    window ends.
//  - App-wide ('*'): 100 failures within 15 minutes locks everyone out until
//    the window ends — the backstop against guessing from many real addresses.
//
// Sessions last 90 days, so a lockout only ever delays a fresh sign-in.

export const WINDOW_MS = 15 * 60 * 1000;
export const PER_ADDRESS = 10;
export const APP_WIDE = 100;
const ALL = '*';

type Row = { key: string; failures: number; window_start: string };

// The caller's address. Cloudflare sets CF-Connecting-IP itself on every
// request it passes to the Worker, replacing whatever the caller sent under
// that name, so it cannot be faked. X-Forwarded-For is never read: its front
// entries are the caller's to invent, and keying on them would let a script
// dodge the per-address limit with a fresh fake address on every try.
export function clientAddress(headers: Headers): string {
  // Absent only where there is no Cloudflare in front (local dev).
  return headers.get('cf-connecting-ip')?.trim() || 'unknown';
}

export async function isLockedOut(address: string, now = new Date()): Promise<boolean> {
  const since = new Date(now.getTime() - WINDOW_MS).toISOString();
  const rows = await queryD1<Row>(
    'SELECT key, failures, window_start FROM login_attempts WHERE key IN (?, ?) AND window_start > ?',
    [address, ALL, since]
  );
  return rows.some((r) => r.failures >= (r.key === ALL ? APP_WIDE : PER_ADDRESS));
}

export async function recordFailure(address: string, now = new Date()): Promise<void> {
  const at = now.toISOString();
  const since = new Date(now.getTime() - WINDOW_MS).toISOString();
  // A window that has run out starts again at 1.
  const upsert =
    'INSERT INTO login_attempts (key, failures, window_start) VALUES (?, 1, ?) ' +
    'ON CONFLICT(key) DO UPDATE SET ' +
    'failures = CASE WHEN window_start <= ? THEN 1 ELSE failures + 1 END, ' +
    'window_start = CASE WHEN window_start <= ? THEN excluded.window_start ELSE window_start END';
  await queryD1(upsert, [address, at, since, since]);
  await queryD1(upsert, [ALL, at, since, since]);
}

export async function clearFailures(address: string): Promise<void> {
  await queryD1('DELETE FROM login_attempts WHERE key = ?', [address]);
}
