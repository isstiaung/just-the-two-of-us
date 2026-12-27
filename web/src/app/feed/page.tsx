'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import AppHeader from '@/components/AppHeader';
import AddMoment from '@/components/AddMoment';
import NoticingCard, { type MomentEntry } from '@/components/consumer/NoticingCard';
import EmptyState from '@/components/consumer/EmptyState';
import { useMe } from '@/lib/useMe';
import { getJson } from '@/lib/getJson';
import LoadFailed from '@/components/LoadFailed';
import { monthEndIso, monthLabel } from '@/lib/dates';
import { useIsNew } from '@/lib/useSeen';

const PAGE = 10;

export default function FeedPage() {
  const [moments, setMoments] = useState<MomentEntry[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failed, setFailed] = useState(false);
  // "Show more" ignores taps while a page is on its way.
  const busy = useRef(false);
  // Bumped by every fresh load; a page that comes back after one is stale.
  const generation = useRef(0);
  const myRole = useMe();
  const isNew = useIsNew('noticing');
  // Jumping to an older month: the feed then starts at the end of that month
  // instead of at the newest moment. null = the latest.
  const [months, setMonths] = useState<{ month: string; count: number }[]>([]);
  const [from, setFrom] = useState<string | null>(null);
  const fromRef = useRef<string | null>(null);

  // Pages are asked for by cursor — "older than this moment" — never by a
  // count, so removing or adding moments between pages cannot skip or repeat one.
  const load = useCallback(async (after: MomentEntry | null) => {
    const fresh = after === null;
    if (!fresh && busy.current) return;
    const gen = fresh ? ++generation.current : generation.current;
    busy.current = true;
    try {
      const cursor = after
        ? `&before=${encodeURIComponent(after.createdAt)}&beforeId=${encodeURIComponent(after.id)}`
        : fromRef.current
          ? `&before=${encodeURIComponent(monthEndIso(fromRef.current))}`
          : '';
      const data = await getJson<MomentEntry[]>(`/api/feed/noticing?limit=${PAGE}${cursor}`);
      if (gen !== generation.current) return;
      setFailed(false);
      setHasMore(data.length === PAGE);
      setMoments((prev) => {
        if (fresh) return data;
        const seen = new Set(prev.map((e) => e.id));
        return [...prev, ...data.filter((e) => !seen.has(e.id))];
      });
    } catch {
      // Offline or the server hiccuped. Keep what is shown ("Show more" can be
      // tapped again); with nothing to show, say it could not be loaded.
      if (fresh && gen === generation.current) setFailed(true);
    } finally {
      if (gen === generation.current) busy.current = false;
    }
  }, []);

  // Which months there are to jump to. Only a convenience: if it cannot be
  // loaded the picker just stays away.
  const loadMonths = useCallback(async () => {
    try {
      setMonths(await getJson(`/api/feed/noticing/months?offset=${-new Date().getTimezoneOffset()}`));
    } catch {
      /* the feed itself says when it cannot load */
    }
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await Promise.all([load(null), loadMonths()]);
      setLoading(false);
    })();
  }, [load, loadMonths]);

  async function jumpTo(month: string | null) {
    fromRef.current = month;
    setFrom(month);
    setLoading(true);
    await load(null);
    setLoading(false);
  }

  // After adding a moment: back to the latest, where the new one is.
  function refresh() {
    fromRef.current = null;
    setFrom(null);
    load(null);
    loadMonths();
  }

  async function loadMore() {
    const last = moments[moments.length - 1];
    if (!last) return;
    setLoadingMore(true);
    await load(last);
    setLoadingMore(false);
  }

  function handleEdited(saved: MomentEntry) {
    setMoments((prev) => prev.map((m) => (m.id === saved.id ? saved : m)));
  }

  function handleDeleted(id: string) {
    const left = moments.filter((e) => e.id !== id);
    setMoments(left);
    // Removed the last one on screen while older ones exist: fetch them,
    // rather than claim there are no moments.
    if (left.length === 0 && hasMore) load(null);
    loadMonths();
  }

  return (
    <div className="min-h-screen bg-cream-100">
      <AppHeader active="feed" />

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-5">
        <AddMoment onAdded={refresh} />

        {months.length > 1 && (
          <div className="flex items-center justify-end gap-2 text-sm">
            <label htmlFor="jump" className="text-gray-400">
              Jump to
            </label>
            <select
              id="jump"
              value={from ?? ''}
              onChange={(e) => jumpTo(e.target.value || null)}
              className="px-3 py-2 rounded-xl border border-gray-200 bg-white text-gray-700
                         focus:outline-none focus:ring-2 focus:ring-warm-500/30 focus:border-warm-500"
            >
              <option value="">The latest</option>
              {months.map((m) => (
                <option key={m.month} value={m.month}>
                  {monthLabel(m.month)} ({m.count})
                </option>
              ))}
            </select>
          </div>
        )}

        {from && !loading && (
          <p className="text-xs text-gray-400">
            {monthLabel(from)} and earlier ·{' '}
            <button type="button" onClick={() => jumpTo(null)} className="text-warm-600 hover:text-warm-700 font-medium">
              Back to the latest
            </button>
          </p>
        )}

        {loading ? (
          <p className="text-center text-gray-400 animate-pulse font-serif py-16">
            Loading…
          </p>
        ) : failed && moments.length === 0 ? (
          <LoadFailed />
        ) : moments.length === 0 ? (
          <EmptyState message="No moments yet — share the first one 💛" />
        ) : (
          <div className="space-y-4">
            {moments.map((entry) => (
              <NoticingCard
                key={entry.id}
                entry={entry}
                myRole={myRole}
                onDeleted={handleDeleted}
                onEdited={handleEdited}
                isNew={isNew(entry)}
              />
            ))}

            {hasMore && (
              <button
                onClick={loadMore}
                disabled={loadingMore}
                className="w-full py-3 text-sm text-warm-600 hover:text-warm-700
                           transition-colors font-medium disabled:opacity-50"
              >
                {loadingMore ? 'Loading…' : 'Show more'}
              </button>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
