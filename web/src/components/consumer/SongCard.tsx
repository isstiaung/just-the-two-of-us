'use client';

import type { Entry } from '@/lib/schema';
import { formatDistanceToNow } from 'date-fns';
import ReactionBar from './ReactionBar';
import Comments from './Comments';
import type { ReactionMap } from '@/lib/shared';
import type { Role } from '@/lib/useMe';
import { isWebLink, songEmbed } from '@/lib/songEmbed';

export type SongEntry = Entry & { reactions?: ReactionMap; commentCount?: number };

function getSongDomain(url: string): string {
  try {
    const hostname = new URL(url).hostname;
    if (hostname.includes('spotify')) return 'Spotify';
    if (hostname.includes('youtube') || hostname.includes('youtu.be')) return 'YouTube';
    if (hostname.includes('apple')) return 'Apple Music';
    return hostname;
  } catch {
    return 'Link';
  }
}

export default function SongCard({
  entry,
  myRole,
  onDeleted,
}: {
  entry: SongEntry;
  myRole?: Role | null;
  onDeleted?: (id: string) => void;
}) {
  const domain = getSongDomain(entry.content);
  const embed = songEmbed(entry.content);
  const timeAgo = formatDistanceToNow(new Date(entry.createdAt), {
    addSuffix: true,
  });

  async function remove() {
    if (!confirm('Remove this song?')) return;
    const res = await fetch(`/api/entries/${entry.id}`, { method: 'DELETE' }).catch(() => null);
    if (!res?.ok) {
      alert('Could not remove that — try again?');
      return;
    }
    onDeleted?.(entry.id);
  }

  return (
    <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
      {/* The player itself, when we know how to embed the link. */}
      {embed && (
        <div
          className={`mb-4 rounded-xl overflow-hidden bg-cream-50 ${embed.video ? 'aspect-video' : ''}`}
          style={embed.video ? undefined : { height: embed.height }}
        >
          <iframe
            src={embed.src}
            title={`${embed.provider} player`}
            width="100%"
            height={embed.video ? '100%' : embed.height}
            frameBorder="0"
            allow="autoplay *; encrypted-media *; fullscreen *; clipboard-write; picture-in-picture"
            allowFullScreen
            loading="lazy"
            sandbox="allow-forms allow-popups allow-same-origin allow-scripts allow-presentation"
            className="block w-full h-full"
          />
        </div>
      )}

      <div className="flex items-start justify-between gap-3">
        {isWebLink(entry.content) ? (
          <a
            href={entry.content}
            target="_blank"
            rel="noopener noreferrer"
            className={`flex items-center gap-3 text-warm-600 hover:text-warm-700 transition-colors ${
              embed ? 'text-sm' : ''
            }`}
          >
            {!embed && <span className="text-2xl">{'🎵'}</span>}
            <span className="font-medium underline underline-offset-2">
              {embed ? `Open in ${domain}` : `Listen on ${domain}`}
            </span>
          </a>
        ) : (
          <span className="text-gray-500 break-all">{entry.content}</span>
        )}
        {onDeleted && (
          <button
            onClick={remove}
            className="text-gray-300 hover:text-red-400 transition-colors text-sm shrink-0"
            title="Remove"
          >
            ✕
          </button>
        )}
      </div>

      {entry.note && (
        <p className="mt-3 font-serif text-gray-600 italic text-sm leading-relaxed">
          &ldquo;{entry.note}&rdquo;
        </p>
      )}

      <p className="mt-2 text-xs text-gray-400">{timeAgo}</p>

      {myRole && (
        <>
          <ReactionBar entryId={entry.id} initial={entry.reactions ?? {}} myRole={myRole} />
          <Comments entryId={entry.id} count={entry.commentCount ?? 0} myRole={myRole} />
        </>
      )}
    </div>
  );
}
