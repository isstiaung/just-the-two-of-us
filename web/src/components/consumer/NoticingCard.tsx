'use client';

import NewTag from '@/components/NewTag';
import { useState } from 'react';
import type { Entry } from '@/lib/schema';
import { formatDistanceToNow } from 'date-fns';
import PhotoGrid from './PhotoGrid';
import { momentCaption } from '@/lib/moments';
import ReactionBar from './ReactionBar';
import Comments from './Comments';
import EditWords from '../EditWords';
import type { ReactionMap } from '@/lib/shared';
import type { Role } from '@/lib/useMe';

// A moment as the feed API returns it: the entry plus its full photo list.
export type MomentEntry = Entry & {
  mediaKeys?: string[];
  reactions?: ReactionMap;
  commentCount?: number;
};

export default function NoticingCard({
  entry,
  myRole,
  onDeleted,
  onEdited,
  isNew = false,
}: {
  // Added by the other person since you last looked at Moments.
  isNew?: boolean;
  entry: MomentEntry;
  myRole?: Role | null;
  onDeleted?: (id: string) => void;
  // Given where the caption may be changed (the Moments page): shows Edit.
  onEdited?: (entry: MomentEntry) => void;
}) {
  const [editing, setEditing] = useState(false);
  const { caption, note } = momentCaption(entry);
  const photos =
    entry.mediaKeys && entry.mediaKeys.length > 0
      ? entry.mediaKeys
      : entry.mediaKey
        ? [entry.mediaKey]
        : [];
  const timeAgo = formatDistanceToNow(new Date(entry.createdAt), {
    addSuffix: true,
  });

  async function remove() {
    if (!confirm('Remove this moment?')) return;
    const res = await fetch(`/api/entries/${entry.id}`, { method: 'DELETE' }).catch(() => null);
    if (!res?.ok) {
      alert('Could not remove that — try again?');
      return;
    }
    onDeleted?.(entry.id);
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      {/* Photos — one full-width, or a tiled grid that opens a viewer */}
      {entry.contentType === 'photo' && <PhotoGrid mediaKeys={photos} />}

      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            {editing && onEdited && (
              <EditWords
                entry={entry}
                caption={caption}
                onCancel={() => setEditing(false)}
                onSaved={(saved) => {
                  setEditing(false);
                  onEdited({ ...entry, ...saved });
                }}
              />
            )}

            {/* The caption — typed into the form, whatever kind of moment */}
            {!editing && caption && (
              <p
                className={`font-serif text-gray-800 leading-relaxed ${
                  entry.contentType === 'text' ? 'text-lg' : 'text-base'
                }`}
              >
                {caption}
              </p>
            )}

            {/* Voice note */}
            {entry.contentType === 'voice' && entry.mediaKey && (
              <audio
                controls
                preload="none"
                className={`w-full ${caption ? 'mt-3' : ''}`}
                src={`/api/media/${encodeURIComponent(entry.mediaKey)}`}
              />
            )}

            {/* Legacy second line, when an older row carries one */}
            {note && (
              <p className="font-serif text-gray-500 text-sm italic mt-2 leading-relaxed">
                {note}
              </p>
            )}
          </div>

          {onEdited && !editing && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="text-gray-300 hover:text-gray-500 transition-colors text-sm shrink-0"
              title="Edit"
              aria-label="Edit this moment"
            >
              ✎
            </button>
          )}
          {onDeleted && !editing && (
            <button
              onClick={remove}
              className="text-gray-300 hover:text-red-400 transition-colors text-sm shrink-0"
              title="Remove"
            >
              ✕
            </button>
          )}
        </div>

        <p className="mt-3 text-xs text-gray-400">
          {timeAgo}
          {isNew && <NewTag className="ml-2" />}
        </p>

        {myRole && (
          <>
            <ReactionBar entryId={entry.id} initial={entry.reactions ?? {}} myRole={myRole} />
            <Comments entryId={entry.id} count={entry.commentCount ?? 0} myRole={myRole} />
          </>
        )}
      </div>
    </div>
  );
}
