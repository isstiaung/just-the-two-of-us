import { describe, it, expect, vi, afterEach } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

const load = async () => {
  vi.resetModules();
  return import('@/lib/appName');
};

describe("the app's name", () => {
  it('is "Just the Two of Us" unless a copy sets its own', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_NAME', '');
    vi.stubEnv('NEXT_PUBLIC_APP_SHORT_NAME', '  ');
    const { APP_NAME, APP_SHORT_NAME } = await load();
    expect(APP_NAME).toBe('Just the Two of Us');
    expect(APP_SHORT_NAME).toBe('Two of Us');
  });

  it('comes from the environment, and the short name follows it', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_NAME', ' Our Place ');
    vi.stubEnv('NEXT_PUBLIC_APP_SHORT_NAME', '');
    const { APP_NAME, APP_SHORT_NAME } = await load();
    expect(APP_NAME).toBe('Our Place');
    expect(APP_SHORT_NAME).toBe('Our Place');
  });

  it('takes a separate short name for the home screen', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_NAME', 'The Long Name of Our Place');
    vi.stubEnv('NEXT_PUBLIC_APP_SHORT_NAME', 'Our Place');
    const { APP_NAME, APP_SHORT_NAME } = await load();
    expect(APP_NAME).toBe('The Long Name of Our Place');
    expect(APP_SHORT_NAME).toBe('Our Place');
  });

  it('is what the manifest and the page title use', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_NAME', 'Our Place');
    vi.stubEnv('NEXT_PUBLIC_APP_SHORT_NAME', '');
    vi.resetModules();
    const manifest = (await import('@/app/manifest')).default();
    expect(manifest.name).toBe('Our Place');
    expect(manifest.short_name).toBe('Our Place');
  });

  it('says "A shared space for two" under its name unless a copy sets its own line', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_TAGLINE', '  ');
    const { APP_TAGLINE } = await load();
    expect(APP_TAGLINE).toBe('A shared space for two');
    expect((await import('@/app/manifest')).default().description).toBe('A shared space for two');
  });

  it('takes its line from the environment, for the sign-in page and the install description', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_TAGLINE', ' Ours alone ');
    const { APP_TAGLINE } = await load();
    expect(APP_TAGLINE).toBe('Ours alone');
    expect((await import('@/app/manifest')).default().description).toBe('Ours alone');
  });
});
