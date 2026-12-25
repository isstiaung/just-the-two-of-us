import { describe, it, expect, vi } from 'vitest';
import { NextResponse } from 'next/server';
import { request, params, json } from '@/test/helpers';

// A stand-in for whatever is in web/extensions/ at build time.
vi.mock('@/lib/extensions/server', () => ({
  serverExtensions: new Map([
    [
      'echo',
      {
        api: async (req: Request, { path, role }: { path: string[]; role: string }) =>
          path[0] === 'hello' ? NextResponse.json({ path, role, method: req.method }) : null,
      },
    ],
    ['silent', {}],
  ]),
}));

const call = async (ext: string, path: string[], opts: Parameters<typeof request>[1] = {}) => {
  const { GET, POST } = await import('@/app/api/x/[ext]/[[...path]]/route');
  const handler = opts.body ? POST : GET;
  return handler(await request(`/api/x/${ext}/${path.join('/')}`, opts), params({ ext, path }));
};

describe('/api/x/:extension', () => {
  it('hands a signed-in request to the extension, with the path and who is asking', async () => {
    const got = await call('echo', ['hello', 'there'], { as: 'consumer' });
    expect(await json(got)).toEqual({ path: ['hello', 'there'], role: 'consumer', method: 'GET' });
    const posted = await call('echo', ['hello'], { as: 'publisher', body: { a: 1 } });
    expect((await json(posted)).method).toBe('POST');
  });

  it('never reaches an extension without a session', async () => {
    expect((await call('echo', ['hello'])).status).toBe(401);
  });

  it('is a plain 404 for an unknown extension, one with no API, or a path it does not answer', async () => {
    expect((await call('nope', ['hello'], { as: 'consumer' })).status).toBe(404);
    expect((await call('silent', ['hello'], { as: 'consumer' })).status).toBe(404);
    expect((await call('echo', ['other'], { as: 'consumer' })).status).toBe(404);
  });
});
