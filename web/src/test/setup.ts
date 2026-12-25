import { beforeEach, vi } from 'vitest';
import { resetTestDatabase } from './d1.sqlite';

// Every test talks to an in-memory SQLite database instead of Cloudflare D1.
// vi.mock resolves the module id, so both '@/lib/d1' and the relative './d1'
// import inside lib/db.ts land on the stand-in.
vi.mock('@/lib/d1', () => import('./d1.sqlite'));

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-hs256-signing';
process.env.PUBLISHER_PASSWORD = 'rohan-pass';
process.env.CONSUMER_PASSWORD = 'ananya-pass';
process.env.NEXT_PUBLIC_PUBLISHER_NAME = 'Rohan';
process.env.NEXT_PUBLIC_CONSUMER_NAME = 'Ananya';

// A clean database for every test.
beforeEach(() => {
  resetTestDatabase();
});
