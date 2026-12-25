import { describe, it, expect, vi, afterEach } from 'vitest';
import { uploadTo } from '@/lib/uploadClip';

function file(size: number, name = 'walk.m4a', type = 'audio/mp4') {
  return new File([new Uint8Array(size)], name, { type });
}

afterEach(() => vi.unstubAllGlobals());

describe('uploadTo', () => {
  it('sends the file itself as the body, with its name and type', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ mediaKey: 'noticing/voice-1.m4a' }), { status: 201 })
    );
    vi.stubGlobal('fetch', fetchMock);
    const f = file(10, 'a walk & talk.m4a');
    expect(await uploadTo(f)).toBe('noticing/voice-1.m4a');
    const [url, init] = fetchMock.mock.calls[0];
    const sent = new URL(url, 'http://localhost');
    expect(sent.pathname).toBe('/api/upload');
    expect(sent.searchParams.get('name')).toBe('a walk & talk.m4a');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'audio/mp4' });
    expect(init.body).toBe(f);
  });

  it('labels a file the browser has no type for, so the server goes by its extension', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ mediaKey: 'noticing/voice-2.amr' }), { status: 201 })
    );
    vi.stubGlobal('fetch', fetchMock);
    await uploadTo(file(10, 'rec.amr', ''));
    expect(fetchMock.mock.calls[0][1].headers).toEqual({ 'Content-Type': 'application/octet-stream' });
  });

  it('shows the server’s reason when it refuses the file', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'That file is too big' }), { status: 413 })
    ));
    await expect(uploadTo(file(10))).rejects.toThrow('That file is too big');
  });

  it('gives a plain message when the network fails or the answer makes no sense', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new TypeError('offline')));
    await expect(uploadTo(file(10))).rejects.toThrow('Upload failed');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response('<html>', { status: 200 })));
    await expect(uploadTo(file(10))).rejects.toThrow('Upload failed');
  });
});
