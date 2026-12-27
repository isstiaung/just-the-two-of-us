'use client';

import { useEffect, useRef, useState } from 'react';
import AppHeader from '@/components/AppHeader';
import NoticingCard, { type MomentEntry } from '@/components/consumer/NoticingCard';
import SongCard, { type SongEntry } from '@/components/consumer/SongCard';
import DateCard, { type SharedDateView } from '@/components/consumer/DateCard';
import { todayIso } from '@/lib/dates';
import { useMe } from '@/lib/useMe';
import { getJson } from '@/lib/getJson';

type FoundItem = {
  id: string;
  listId: string;
  listTitle: string;
  listEmoji: string | null;
  title: string;
  label: string | null;
  note: string | null;
  fields: Record<string, string>;
};

type Found = {
  q: string;
  moments: MomentEntry[];
  songs: SongEntry[];
  items: FoundItem[];
  dates: SharedDateView[];
  totals: { moments: number; songs: number; items: number; dates: number };
};

function Group({ title, shown, total, children }: { title: string; shown: number; total: number; children: React.ReactNode }) {
  if (total === 0) return null;
  return (
    <section className="space-y-3">
      <h2 className="font-serif text-xl text-gray-800">
        {title} <span className="text-sm text-gray-400 font-sans">{total}</span>
      </h2>
      {children}
      {total > shown && (
        <p className="text-xs text-gray-400">
          Showing the newest {shown} of {total}. Add a word to narrow it down.
        </p>
      )}
    </section>
  );
}

// Search across everything the two of you have added.
export default function SearchPage() {
  const myRole = useMe();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [searching, setSearching] = useState(false);
  const [failed, setFailed] = useState(false);
  // Only the answer to the latest question is shown.
  const asked = useRef(0);

  // A search can be linked to and come back to: /search?q=…
  useEffect(() => {
    setQuery(new URLSearchParams(window.location.search).get('q') ?? '');
  }, []);

  const words = query.trim();
  useEffect(() => {
    const turn = ++asked.current;
    window.history.replaceState(null, '', words ? `/search?q=${encodeURIComponent(words)}` : '/search');
    if (words.length < 2) {
      setFound(null);
      setSearching(false);
      setFailed(false);
      return;
    }
    setSearching(true);
    // Wait for a pause in the typing before asking.
    const timer = setTimeout(async () => {
      try {
        const data = await getJson<Found>(`/api/search?q=${encodeURIComponent(words)}`);
        if (turn !== asked.current) return;
        setFound(data);
        setFailed(false);
      } catch {
        if (turn === asked.current) setFailed(true);
      } finally {
        if (turn === asked.current) setSearching(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [words]);

  const nothing = found && Object.values(found.totals).every((n) => n === 0);

  return (
    <div className="min-h-screen bg-cream-100">
      <AppHeader active="search" />

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-6">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search moments, songs, lists and dates…"
          aria-label="Search"
          autoFocus
          maxLength={100}
          className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-white text-gray-800
                     placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-warm-500/30
                     focus:border-warm-500 transition-all"
        />

        {failed ? (
          <p className="text-center text-gray-500 py-10" role="alert">
            Couldn’t search just now — try again?
          </p>
        ) : words.length < 2 ? (
          <p className="text-center text-gray-400 font-serif py-10">
            A word or two from a moment, a song, something on a list, or a date.
          </p>
        ) : !found ? (
          <p className="text-center text-gray-400 animate-pulse font-serif py-10">Searching…</p>
        ) : nothing ? (
          <p className="text-center text-gray-400 font-serif py-10">Nothing found for “{found.q}”</p>
        ) : (
          <div className={`space-y-8 transition-opacity ${searching ? 'opacity-60' : ''}`}>
            <Group title="Moments" shown={found.moments.length} total={found.totals.moments}>
              <div className="space-y-4">
                {found.moments.map((entry) => (
                  <NoticingCard key={entry.id} entry={entry} myRole={myRole} />
                ))}
              </div>
            </Group>

            <Group title="Songs" shown={found.songs.length} total={found.totals.songs}>
              <div className="space-y-4">
                {found.songs.map((entry) => (
                  <SongCard key={entry.id} entry={entry} myRole={myRole} />
                ))}
              </div>
            </Group>

            <Group title="On your lists" shown={found.items.length} total={found.totals.items}>
              <div className="space-y-2">
                {found.items.map((item) => (
                  <a
                    key={item.id}
                    href={`/lists/${item.listId}?q=${encodeURIComponent(item.title)}`}
                    className="block bg-white rounded-2xl p-4 shadow-sm border border-gray-100
                               hover:border-warm-500/50 transition-colors"
                  >
                    <p className="font-serif text-lg font-semibold text-gray-800 break-words">{item.title}</p>
                    {(item.note || Object.keys(item.fields).length > 0) && (
                      <p className="text-sm text-gray-500 mt-0.5 break-words">
                        {[item.note, ...Object.values(item.fields)].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    <p className="text-xs text-gray-400 mt-2">
                      {item.listEmoji ? `${item.listEmoji} ` : ''}
                      {item.listTitle}
                      {item.label ? ` · ${item.label}` : ''}
                    </p>
                  </a>
                ))}
              </div>
            </Group>

            <Group title="Dates" shown={found.dates.length} total={found.totals.dates}>
              <div className="space-y-3">
                {found.dates.map((item) => (
                  <DateCard key={item.id} item={item} today={todayIso()} />
                ))}
              </div>
            </Group>
          </div>
        )}
      </main>
    </div>
  );
}
