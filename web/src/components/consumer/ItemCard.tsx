'use client';

import NewTag from '@/components/NewTag';
import { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { PEOPLE } from '@/lib/people';
import Comments from './Comments';
import EditItem, { type EditedItem } from '../EditItem';
import { ItemExtras } from '../ExtensionSlots';
import { asLink, bothLove as bothLoveRule, labelStyle, type ItemView, type ListView } from '@/lib/lists';
import type { Role } from '@/lib/auth';

function Stars({ value, onRate }: { value: number; onRate?: (n: number) => void }) {
  const [hover, setHover] = useState(0);
  const interactive = !!onRate;
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = (hover || value) >= n;
        return (
          <button
            key={n}
            type="button"
            disabled={!interactive}
            onClick={() => onRate?.(n)}
            onMouseEnter={() => interactive && setHover(n)}
            onMouseLeave={() => interactive && setHover(0)}
            className={`text-xl leading-none transition-colors ${
              interactive ? 'cursor-pointer' : 'cursor-default'
            } ${filled ? 'text-warm-500' : 'text-gray-300'}`}
            aria-label={`${n} star${n > 1 ? 's' : ''}`}
          >
            ★
          </button>
        );
      })}
    </div>
  );
}

// One thing on a list: its title, label, extra fields and note, then (on a
// list with stars) each person's rating.
export default function ItemCard({
  list,
  item,
  myRole,
  extras = false,
  onDeleted,
  onEdited,
  onVoted,
  onTicked,
  isNew = false,
}: {
  // Added by the other person since you last looked at this list.
  isNew?: boolean;
  list: ListView;
  item: ItemView;
  myRole: Role;
  // Whether extensions may add to the card (they do on the list's own page).
  extras?: boolean;
  onDeleted?: (id: string) => void;
  // Given where the card may be changed (the list's own page): shows Edit.
  onEdited?: (saved: EditedItem) => void;
  onVoted?: (id: string, votes: Record<string, number>, avg: number | null) => void;
  onTicked?: (id: string, doneAt: string | null, doneBy: string | null) => void;
}) {
  const otherRole: Role = myRole === 'publisher' ? 'consumer' : 'publisher';
  const [votes, setVotes] = useState<Record<string, number>>(item.votes);
  const [avg, setAvg] = useState<number | null>(item.avg);
  const [revealed, setRevealed] = useState(item.revealed);
  const [rateError, setRateError] = useState('');
  const [done, setDone] = useState<{ at: string; by: string | null } | null>(
    item.doneAt ? { at: item.doneAt, by: item.doneBy ?? null } : null
  );
  const [editing, setEditing] = useState(false);

  // The list this card sits in can be reloaded (after adding something, say)
  // with newer ratings from the other person. Take those in — state copied
  // once at mount would go on showing the old ones.
  const fromServer = JSON.stringify([item.votes, item.avg, item.revealed, item.doneAt ?? null, item.doneBy ?? null]);
  const [synced, setSynced] = useState(fromServer);
  if (synced !== fromServer) {
    setSynced(fromServer);
    setVotes(item.votes);
    setAvg(item.avg);
    setRevealed(item.revealed);
    setDone(item.doneAt ? { at: item.doneAt, by: item.doneBy ?? null } : null);
  }

  const myRating = votes[myRole] ?? 0;
  const theirRating = votes[otherRole] ?? 0;
  // Both of you gave it 4 or 5 — same rule as the filter chip.
  const bothLove = bothLoveRule({ revealed, votes });

  const author =
    item.createdBy === 'publisher' || item.createdBy === 'consumer' ? PEOPLE[item.createdBy] : null;
  const timeAgo = formatDistanceToNow(new Date(item.createdAt), { addSuffix: true });
  const shown = list.fields.filter((name) => item.fields[name]);

  async function rate(n: number) {
    const before = votes;
    setRateError('');
    setVotes((v) => ({ ...v, [myRole]: n })); // optimistic
    try {
      const res = await fetch(`/api/items/${item.id}/rating`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating: n }),
      });
      if (!res.ok) throw new Error('not saved');
      const data = await res.json();
      setVotes(data.votes);
      setAvg(data.avg);
      setRevealed(true); // rating unlocks the other person's stars
      onVoted?.(item.id, data.votes, data.avg);
    } catch {
      // Not saved: put the stars back so the card never shows a rating that
      // isn't stored.
      setVotes(before);
      setRateError('Couldn’t save your stars — try again?');
    }
  }

  async function tick() {
    const before = done;
    const next = !done;
    setRateError('');
    setDone(next ? { at: new Date().toISOString(), by: myRole } : null); // optimistic
    try {
      const res = await fetch(`/api/items/${item.id}/done`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ done: next }),
      });
      if (!res.ok) throw new Error('not saved');
      const data = await res.json();
      setDone(data.doneAt ? { at: data.doneAt, by: data.doneBy ?? null } : null);
      onTicked?.(item.id, data.doneAt ?? null, data.doneBy ?? null);
    } catch {
      // Not saved: put the tick back as it was.
      setDone(before);
      setRateError('Couldn’t save that tick — try again?');
    }
  }

  const tickedBy = done?.by === 'publisher' || done?.by === 'consumer' ? PEOPLE[done.by] : null;

  async function remove() {
    if (!confirm(`Remove "${item.title}"?`)) return;
    const res = await fetch(`/api/items/${item.id}`, { method: 'DELETE' }).catch(() => null);
    if (!res?.ok) {
      alert('Could not remove that — try again?');
      return;
    }
    onDeleted?.(item.id);
  }

  if (editing && onEdited) {
    return (
      <EditItem
        list={list}
        item={item}
        onCancel={() => setEditing(false)}
        onSaved={(saved) => {
          setEditing(false);
          onEdited(saved);
        }}
      />
    );
  }

  return (
    <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex flex-col h-full">
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-3 min-w-0">
          {list.ticks && (
            <button
              type="button"
              role="checkbox"
              aria-checked={!!done}
              aria-label={`${item.title}, done`}
              onClick={tick}
              className={`h-6 w-6 shrink-0 self-center rounded-md border text-sm leading-none flex items-center
                          justify-center transition-colors ${
                            done
                              ? 'bg-warm-600 border-warm-600 text-white'
                              : 'border-gray-300 text-transparent hover:border-warm-500'
                          }`}
            >
              ✓
            </button>
          )}
          <h3
            className={`font-serif text-2xl font-semibold break-words min-w-0 ${
              list.ticks && done ? 'text-gray-400 line-through decoration-1' : 'text-gray-800'
            }`}
          >
            {item.title}
          </h3>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {item.label && (
            <span
              className={`text-xs font-medium px-2.5 py-0.5 rounded-full ${labelStyle(list.labels, item.label).chip}`}
            >
              {item.label}
            </span>
          )}
          {onEdited && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="text-gray-300 hover:text-gray-500 transition-colors text-sm"
              title="Edit"
              aria-label={`Edit ${item.title}`}
            >
              ✎
            </button>
          )}
          {onDeleted && (
            <button
              onClick={remove}
              className="text-gray-300 hover:text-red-400 transition-colors text-sm"
              title="Remove"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {shown.length > 0 && (
        <dl className="mt-2 space-y-0.5 text-sm">
          {shown.map((name) => {
            const value = item.fields[name];
            const link = asLink(value);
            return (
              <div key={name} className="flex gap-2">
                <dt className="text-gray-400 shrink-0">{name}</dt>
                <dd className="text-gray-600 min-w-0 break-words">
                  {link ? (
                    <a
                      href={link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-warm-600 underline underline-offset-2 break-all"
                    >
                      {new URL(link).hostname.replace(/^www\./, '')}
                    </a>
                  ) : (
                    value
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      )}

      {item.note && <p className="mt-2 text-sm text-gray-500 leading-relaxed">{item.note}</p>}

      {extras && <ItemExtras list={list} item={item} myRole={myRole} />}

      {list.stars && (
        <div className="mt-4 space-y-2">
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-gray-500 w-20 truncate">
              {PEOPLE[myRole]} <span className="text-gray-300">(you)</span>
            </span>
            <Stars value={myRating} onRate={rate} />
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-gray-500 w-20 truncate">{PEOPLE[otherRole]}</span>
            {revealed && theirRating ? (
              <Stars value={theirRating} />
            ) : (
              <span className="text-xs text-gray-400 italic">
                {!revealed && item.theyRated ? 'rated — hidden until you rate' : 'no rating yet'}
              </span>
            )}
          </div>
        </div>
      )}

      {rateError && (
        <p className="mt-2 text-xs text-red-500" role="alert">
          {rateError}
        </p>
      )}

      {list.stars && revealed && avg != null && (
        <p className="mt-3 text-xs text-gray-400">
          Average <span className="text-warm-600 font-medium">{avg.toFixed(1)}</span> ★
          {bothLove && (
            <span className="ml-2 inline-block px-2 py-0.5 rounded-full bg-warm-500/15 text-warm-700 font-medium">
              you both love this
            </span>
          )}
        </p>
      )}

      {/* On a blind list, comments unlock together with the other person's stars. */}
      <Comments
        key={revealed ? 'open' : 'locked'}
        entryId={item.id}
        count={item.commentCount ?? 0}
        myRole={myRole}
        locked={list.blind && !revealed}
      />

      {/* mt-auto keeps the footer on the card's bottom edge, so cards sitting
          side by side in the grid line up however tall they end up. */}
      <div className="mt-auto">
        <p className="mt-4 pt-3 border-t border-gray-100 text-xs text-gray-400">
          {author ? `Added by ${author} · ${timeAgo}` : `Added ${timeAgo}`}
          {list.ticks && done ? ` · ticked off${tickedBy ? ` by ${tickedBy}` : ''}` : ''}
          {isNew && <NewTag className="ml-2" />}
        </p>
      </div>
    </div>
  );
}
