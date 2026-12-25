import { describe, it, expect, vi, afterEach } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('display names', () => {
  it('come from the environment', async () => {
    vi.stubEnv('NEXT_PUBLIC_PUBLISHER_NAME', ' Kiran ');
    vi.stubEnv('NEXT_PUBLIC_CONSUMER_NAME', 'Zoya');
    vi.resetModules();
    const { PEOPLE } = await import('@/lib/people');
    expect(PEOPLE).toEqual({ publisher: 'Kiran', consumer: 'Zoya' });
  });

  it('fall back to neutral placeholders, never to a real person', async () => {
    vi.stubEnv('NEXT_PUBLIC_PUBLISHER_NAME', '');
    vi.stubEnv('NEXT_PUBLIC_CONSUMER_NAME', '   ');
    vi.resetModules();
    const { PEOPLE } = await import('@/lib/people');
    expect(PEOPLE).toEqual({ publisher: 'Person One', consumer: 'Person Two' });
  });
});
