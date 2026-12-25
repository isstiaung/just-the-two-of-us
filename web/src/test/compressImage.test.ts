import { describe, it, expect, vi, afterEach } from 'vitest';
import { fitWithin, compressImage, PhotoError } from '@/lib/compressImage';

describe('fitWithin', () => {
  it('leaves small images alone', () => {
    expect(fitWithin(800, 600, 2000)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(2000, 1000, 2000)).toEqual({ width: 2000, height: 1000 });
  });

  it('scales the longest side down to the limit and keeps the ratio', () => {
    expect(fitWithin(4000, 3000, 2000)).toEqual({ width: 2000, height: 1500 });
    expect(fitWithin(3000, 4000, 2000)).toEqual({ width: 1500, height: 2000 });
    expect(fitWithin(6000, 1000, 2000)).toEqual({ width: 2000, height: 333 });
  });
});

describe('compressImage with a photo the browser cannot decode', () => {
  const undecodable = () => vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('cannot decode')));
  afterEach(() => vi.unstubAllGlobals());

  it('refuses a HEIC rather than store something only some phones can show', async () => {
    undecodable();
    const heic = new File([new Uint8Array(10)], 'IMG_1234.HEIC', { type: 'image/heic' });
    await expect(compressImage(heic)).rejects.toBeInstanceOf(PhotoError);
    await expect(compressImage(heic)).rejects.toThrow('IMG_1234.HEIC');
    // Some browsers report no type at all for HEIC; the extension still counts.
    const untyped = new File([new Uint8Array(10)], 'IMG_1234.heic', { type: '' });
    await expect(compressImage(untyped)).rejects.toBeInstanceOf(PhotoError);
  });

  it('still uploads a JPEG or PNG as it is, and leaves non-images alone', async () => {
    undecodable();
    const jpg = new File([new Uint8Array(10)], 'a.jpg', { type: 'image/jpeg' });
    expect(await compressImage(jpg)).toBe(jpg);
    const audio = new File([new Uint8Array(10)], 'a.m4a', { type: 'audio/mp4' });
    expect(await compressImage(audio)).toBe(audio);
  });
});
