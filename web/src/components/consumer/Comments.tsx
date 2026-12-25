'use client';

import { useEffect, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { PEOPLE } from '@/lib/people';
import type { CommentView } from '@/lib/comments';
import type { Role } from '@/lib/useMe';

const LOAD_FAILED = 'Couldn’t load the comments — try again?';

// "💬 2" toggles an inline thread: the comments, then a box to add one. You
// can remove only your own. On a blind list item you have not rated, the
// thread stays closed and says so — the count still shows.
export default function Comments({
  entryId,
  count: initialCount,
  myRole,
  locked = false,
}: {
  entryId: string;
  count: number;
  myRole: Role;
  locked?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(initialCount);
  const [list, setList] = useState<CommentView[] | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    try {
      const res = await fetch(`/api/entries/${entryId}/comments`);
      if (!res.ok) throw new Error('not loaded');
      const data = await res.json();
      setCount(data.count);
      setList(data.locked ? [] : data.comments);
      // A "couldn't load" from an earlier try no longer applies; a "couldn't
      // post" from just now still does, so only that one message is cleared.
      setError((e) => (e === LOAD_FAILED ? '' : e));
    } catch {
      setList((prev) => prev ?? []);
      setError(LOAD_FAILED);
    }
  }

  // When the list this card sits in reloads with a new count (the other person
  // commented), take the count in and refresh an open thread.
  useEffect(() => {
    setCount(initialCount);
    if (list !== null) load();
    // Only a changed count from the server should trigger this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCount]);

  async function toggle() {
    if (locked) return;
    const next = !open;
    setOpen(next);
    if (next && list === null) await load();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/entries/${entryId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body }),
      });
      if (!res.ok) throw new Error('not sent');
      const c: CommentView = await res.json();
      setList((prev) => [...(prev ?? []), c]);
      setCount((n) => n + 1);
      setDraft('');
    } catch {
      // The words stay in the box, ready to send again.
      setError('Couldn’t post that — try again?');
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setError('');
    const res = await fetch(`/api/comments/${id}`, { method: 'DELETE' }).catch(() => null);
    if (!res?.ok) {
      setError('Couldn’t remove that — try again?');
      return;
    }
    setList((prev) => (prev ?? []).filter((c) => c.id !== id));
    setCount((n) => Math.max(0, n - 1));
  }

  const label =
    count === 0 ? 'Comment' : `${count} ${count === 1 ? 'comment' : 'comments'}`;

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={toggle}
        disabled={locked}
        className={`text-xs transition-colors ${
          locked
            ? 'text-gray-300 cursor-default'
            : open
              ? 'text-warm-600'
              : 'text-gray-400 hover:text-gray-600'
        }`}
        title={locked ? 'Rate this to read the comments' : undefined}
      >
        💬 {label}
        {locked && count > 0 && <span className="italic"> · rate to read</span>}
      </button>

      {open && !locked && (
        <div className="mt-3 space-y-3">
          {list === null ? (
            <p className="text-xs text-gray-400 animate-pulse">Loading…</p>
          ) : (
            list.map((c) => (
              <div key={c.id} className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-gray-400">
                    <span className="font-medium text-gray-500">
                      {PEOPLE[c.author]}
                    </span>{' '}
                    · {formatDistanceToNow(new Date(c.createdAt), { addSuffix: true })}
                  </p>
                  <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
                    {c.body}
                  </p>
                </div>
                {c.author === myRole && (
                  <button
                    type="button"
                    onClick={() => remove(c.id)}
                    className="text-gray-300 hover:text-red-400 text-xs shrink-0"
                    title="Remove your comment"
                    aria-label="Remove your comment"
                  >
                    ✕
                  </button>
                )}
              </div>
            ))
          )}

          {error && (
            <p className="text-xs text-red-500" role="alert">
              {error}
            </p>
          )}

          <form onSubmit={submit} className="flex gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Say something…"
              maxLength={1000}
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm
                         text-gray-800 placeholder-gray-400 focus:outline-none
                         focus:ring-2 focus:ring-warm-500/30 focus:border-warm-500"
            />
            <button
              type="submit"
              disabled={busy || !draft.trim()}
              className="px-4 py-2 rounded-xl bg-warm-600 text-white text-sm font-medium
                         hover:bg-warm-700 disabled:opacity-50 transition-colors"
            >
              Post
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
