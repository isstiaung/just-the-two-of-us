import { describe, it, expect } from 'vitest';
import { momentCaption } from '@/lib/moments';
import { POST } from '@/app/api/entries/route';
import { request, json } from '@/test/helpers';

const OLD = '2026-09-01T10:00:00.000Z';
const NEW = '2026-12-01T10:00:00.000Z';

describe('momentCaption', () => {
  it('hides the filename placeholders early rows carry', () => {
    expect(momentCaption({ contentType: 'photo', content: 'IMG_0012.JPG', note: null, createdAt: OLD })).toEqual({ caption: null, note: null });
    expect(momentCaption({ contentType: 'photo', content: '3 photos', note: 'the beach', createdAt: OLD })).toEqual({ caption: null, note: 'the beach' });
    expect(momentCaption({ contentType: 'voice', content: 'media', note: null, createdAt: OLD })).toEqual({ caption: null, note: null });
    expect(momentCaption({ contentType: 'photo', content: 'food', note: null, createdAt: OLD })).toEqual({ caption: 'food', note: null });
  });

  it('always shows a caption typed after the fix, even one that looks like a filename', () => {
    expect(momentCaption({ contentType: 'photo', content: 'So...cute', note: null, createdAt: NEW })).toEqual({ caption: 'So...cute', note: null });
    expect(momentCaption({ contentType: 'photo', content: 'Sunday.bliss', note: null, createdAt: NEW })).toEqual({ caption: 'Sunday.bliss', note: null });
    expect(momentCaption({ contentType: 'photo', content: '3 photos', note: null, createdAt: NEW })).toEqual({ caption: '3 photos', note: null });
    expect(momentCaption({ contentType: 'voice', content: '', note: null, createdAt: NEW })).toEqual({ caption: null, note: null });
  });

  it('prints text moments as-is and the same words once', () => {
    expect(momentCaption({ contentType: 'text', content: 'saw a dog', note: 'ctx', createdAt: NEW })).toEqual({ caption: 'saw a dog', note: 'ctx' });
    expect(momentCaption({ contentType: 'photo', content: 'food', note: 'food', createdAt: OLD })).toEqual({ caption: 'food', note: null });
  });
});

describe('media-only moments', () => {
  it('may have an empty caption, while text moments still need words', async () => {
    const photo = await POST(await request('/api/entries', {
      as: 'publisher',
      body: { channel: 'noticing', contentType: 'photo', content: '', mediaKey: 'noticing/photo-1.jpg', mediaKeys: ['noticing/photo-1.jpg'] },
    }));
    expect(photo.status).toBe(201);
    expect((await json(photo)).content).toBe('');
    const text = await POST(await request('/api/entries', {
      as: 'publisher',
      body: { channel: 'noticing', contentType: 'text', content: '   ' },
    }));
    expect(text.status).toBe(400);
    const song = await POST(await request('/api/entries', {
      as: 'publisher',
      body: { channel: 'jukebox', contentType: 'link', content: '' },
    }));
    expect(song.status).toBe(400);
  });
});
