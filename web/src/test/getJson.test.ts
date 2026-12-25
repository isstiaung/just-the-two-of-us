import { describe, it, expect, vi, afterEach } from 'vitest';
import { getJson, LoadError } from '@/lib/getJson';

afterEach(() => vi.unstubAllGlobals());

const stub = (res: Response | Error) =>
  vi.stubGlobal('fetch', res instanceof Error ? vi.fn().mockRejectedValue(res) : vi.fn().mockResolvedValue(res));

describe('getJson', () => {
  it('returns the parsed body of a good answer', async () => {
    stub(new Response(JSON.stringify([{ id: 'a' }]), { status: 200 }));
    expect(await getJson('/api/feed/name')).toEqual([{ id: 'a' }]);
  });

  it('throws instead of handing back an error body as if it were the list', async () => {
    stub(new Response(JSON.stringify({ error: 'boom' }), { status: 500 }));
    await expect(getJson('/api/feed/name')).rejects.toBeInstanceOf(LoadError);
    stub(new Response('<html>Bad gateway</html>', { status: 502 }));
    await expect(getJson('/api/feed/name')).rejects.toBeInstanceOf(LoadError);
  });

  it('throws when offline or when a 200 is not JSON', async () => {
    stub(new TypeError('Failed to fetch'));
    await expect(getJson('/api/feed/name')).rejects.toBeInstanceOf(LoadError);
    stub(new Response('not json', { status: 200 }));
    await expect(getJson('/api/feed/name')).rejects.toBeInstanceOf(LoadError);
  });

  it('sends a signed-out visitor back to the sign-in page', async () => {
    const replace = vi.fn();
    vi.stubGlobal('window', { location: { replace } });
    stub(new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 }));
    await expect(getJson('/api/feed/name')).rejects.toBeInstanceOf(LoadError);
    expect(replace).toHaveBeenCalledWith('/');
  });
});
