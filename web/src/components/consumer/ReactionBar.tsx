'use client';

import { useState } from 'react';
import { PEOPLE } from '@/lib/people';
import { REACTION_EMOJIS, type ReactionMap } from '@/lib/shared';
import { otherOf, type Role } from '@/lib/useMe';

// Small row of emoji: tap one to react, tap it again to take it back. Shows the
// other person's reaction next to their name.
export default function ReactionBar({
  entryId,
  initial,
  myRole,
}: {
  entryId: string;
  initial: ReactionMap;
  myRole: Role;
}) {
  const [map, setMap] = useState<ReactionMap>(initial);
  const [failed, setFailed] = useState(false);

  // When the list reloads with the other person's new reaction, show it.
  const fromServer = `${initial.publisher ?? ''}|${initial.consumer ?? ''}`;
  const [synced, setSynced] = useState(fromServer);
  if (synced !== fromServer) {
    setSynced(fromServer);
    setMap(initial);
  }

  const mine = map[myRole] ?? null;
  const other = otherOf(myRole);
  const theirs = map[other] ?? null;

  async function react(emoji: string) {
    const before = map;
    const next = mine === emoji ? null : emoji;
    setFailed(false);
    setMap((m) => ({ ...m, [myRole]: next ?? undefined })); // optimistic
    try {
      const res = await fetch(`/api/entries/${entryId}/reaction`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emoji: next }),
      });
      if (!res.ok) throw new Error('not saved');
      const data = await res.json();
      setMap(data.reactions);
    } catch {
      // Not saved: undo, so the row never shows a reaction that isn't stored.
      setMap(before);
      setFailed(true);
    }
  }

  return (
    <div className="mt-3 flex items-center justify-between gap-3 flex-wrap">
      <div className="flex gap-1">
        {REACTION_EMOJIS.map((e) => (
          <button
            key={e}
            type="button"
            onClick={() => react(e)}
            aria-pressed={mine === e}
            aria-label={`React with ${e}`}
            className={`w-9 h-9 rounded-full text-lg leading-none transition-all ${
              mine === e
                ? 'bg-warm-500/15 ring-1 ring-warm-500 scale-110'
                : 'hover:bg-cream-50 opacity-70 hover:opacity-100'
            }`}
          >
            {e}
          </button>
        ))}
      </div>
      {failed && (
        <span className="text-xs text-red-500" role="alert">
          Couldn’t save that — try again?
        </span>
      )}
      {theirs && (
        <span className="text-xs text-gray-400">
          {PEOPLE[other]} <span className="text-base align-middle">{theirs}</span>
        </span>
      )}
    </div>
  );
}
