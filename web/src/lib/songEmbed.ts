// Turn a pasted Spotify / YouTube / Apple Music link into an embeddable
// player URL. Returns null for anything we don't know how to embed, in which
// case the card falls back to a plain link.

export type SongEmbed = {
  provider: 'Spotify' | 'YouTube' | 'Apple Music';
  src: string;
  // Aspect handling: YouTube is a 16:9 video; the others are fixed-height widgets.
  height: number;
  video: boolean;
};

// Only http(s) links may be stored as a song or rendered as one; anything else
// (javascript:, data:, …) would turn the card's link into a script.
export function isWebLink(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  try {
    const { protocol } = new URL(url.trim());
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

export function songEmbed(url: string): SongEmbed | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./, '');

  // Spotify: open.spotify.com/{track|album|playlist|episode}/{id}
  // (also intl-xx/ prefixes, e.g. open.spotify.com/intl-de/track/…)
  if (host === 'open.spotify.com') {
    const m = u.pathname.match(/\/(?:intl-[a-z]{2}\/)?(track|album|playlist|episode|show)\/([A-Za-z0-9]+)/);
    if (m) {
      return {
        provider: 'Spotify',
        src: `https://open.spotify.com/embed/${m[1]}/${m[2]}`,
        height: m[1] === 'track' || m[1] === 'episode' ? 152 : 352,
        video: false,
      };
    }
    return null;
  }

  // YouTube: youtu.be/{id}, youtube.com/watch?v={id}, youtube.com/shorts/{id},
  // youtube.com/embed/{id}, music.youtube.com/watch?v={id}
  if (host === 'youtu.be' || host.endsWith('youtube.com')) {
    let id: string | null = null;
    if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0] || null;
    else if (u.searchParams.get('v')) id = u.searchParams.get('v');
    else {
      const m = u.pathname.match(/\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{6,})/);
      if (m) id = m[1];
    }
    if (id && /^[A-Za-z0-9_-]{6,}$/.test(id)) {
      const start = u.searchParams.get('t');
      const startSec = start ? parseYouTubeTime(start) : 0;
      return {
        provider: 'YouTube',
        src: `https://www.youtube-nocookie.com/embed/${id}${startSec ? `?start=${startSec}` : ''}`,
        height: 0,
        video: true,
      };
    }
    return null;
  }

  // Apple Music: music.apple.com/{cc}/{album|playlist|song}/{slug}/{id}[?i=trackId]
  if (host === 'music.apple.com') {
    if (/\/[a-z]{2}\/(album|playlist|song|music-video)\//.test(u.pathname)) {
      return {
        provider: 'Apple Music',
        src: `https://embed.music.apple.com${u.pathname}${u.search}`,
        height: u.searchParams.has('i') || u.pathname.includes('/song/') ? 175 : 450,
        video: false,
      };
    }
    return null;
  }

  return null;
}

// "1m30s", "90", "90s" -> seconds
function parseYouTubeTime(t: string): number {
  if (/^\d+$/.test(t)) return parseInt(t, 10);
  const m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!m) return 0;
  return (parseInt(m[1] || '0') * 3600) + (parseInt(m[2] || '0') * 60) + parseInt(m[3] || '0');
}
