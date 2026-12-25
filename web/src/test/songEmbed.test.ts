import { describe, it, expect } from 'vitest';
import { isWebLink, songEmbed } from '@/lib/songEmbed';

describe('songEmbed', () => {
  it('embeds Spotify tracks, albums, and playlists', () => {
    expect(songEmbed('https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc')).toMatchObject({
      provider: 'Spotify',
      src: 'https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC',
      height: 152,
    });
    expect(songEmbed('https://open.spotify.com/intl-de/album/1ATL5GLyefJaxhQzSPVrLX')).toMatchObject({
      src: 'https://open.spotify.com/embed/album/1ATL5GLyefJaxhQzSPVrLX',
      height: 352,
    });
  });

  it('embeds every YouTube link shape, keeping a start time', () => {
    const src = 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ';
    expect(songEmbed('https://www.youtube.com/watch?v=dQw4w9WgXcQ')?.src).toBe(src);
    expect(songEmbed('https://youtu.be/dQw4w9WgXcQ')?.src).toBe(src);
    expect(songEmbed('https://youtube.com/shorts/dQw4w9WgXcQ')?.src).toBe(src);
    expect(songEmbed('https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=x')?.src).toBe(src);
    expect(songEmbed('https://youtu.be/dQw4w9WgXcQ?t=1m30s')?.src).toBe(`${src}?start=90`);
    expect(songEmbed('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=45')?.src).toBe(`${src}?start=45`);
    expect(songEmbed('https://youtu.be/dQw4w9WgXcQ')?.video).toBe(true);
  });

  it('embeds Apple Music albums and songs', () => {
    expect(
      songEmbed('https://music.apple.com/in/album/kun-faya-kun/1440844444?i=1440844567')
    ).toMatchObject({
      provider: 'Apple Music',
      src: 'https://embed.music.apple.com/in/album/kun-faya-kun/1440844444?i=1440844567',
      height: 175,
    });
    expect(songEmbed('https://music.apple.com/us/playlist/x/pl.abc')?.height).toBe(450);
  });

  it('returns null for anything else', () => {
    expect(songEmbed('https://example.com/song')).toBeNull();
    expect(songEmbed('not a url')).toBeNull();
    expect(songEmbed('https://open.spotify.com/')).toBeNull();
    expect(songEmbed('https://www.youtube.com/')).toBeNull();
  });
});

describe('isWebLink', () => {
  it('accepts only http(s) links', () => {
    expect(isWebLink('https://youtu.be/x')).toBe(true);
    expect(isWebLink(' http://a.com ')).toBe(true);
    expect(isWebLink('javascript:alert(1)')).toBe(false);
    expect(isWebLink('JAVASCRIPT:alert(1)')).toBe(false);
    expect(isWebLink('data:text/html,hi')).toBe(false);
    expect(isWebLink('spotify')).toBe(false);
    expect(isWebLink(null)).toBe(false);
  });
});
