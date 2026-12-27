import { describe, it, expect } from 'vitest';
import { backupName, megabytes } from '@/lib/backup';

describe('the downloaded copy', () => {
  it('is named after the app and the day', () => {
    expect(backupName('Just the Two of Us', '2026-03-10')).toBe('just-the-two-of-us-2026-03-10.zip');
    expect(backupName('  Our Café! ', '2026-03-10')).toBe('our-cafe-2026-03-10.zip');
    expect(backupName('♥', '2026-03-10')).toBe('copy-2026-03-10.zip');
  });

  it('says how big it is', () => {
    expect(megabytes(300)).toBe('1 KB');
    expect(megabytes(200 * 1024)).toBe('200 KB');
    expect(megabytes(12.34 * 1024 * 1024)).toBe('12.3 MB');
  });
});
