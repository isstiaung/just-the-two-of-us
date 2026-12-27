'use client';

import { useCallback, useEffect, useState } from 'react';
import AppHeader from '@/components/AppHeader';
import ListForm from '@/components/ListForm';
import EmptyState from '@/components/consumer/EmptyState';
import LoadFailed from '@/components/LoadFailed';
import { getJson } from '@/lib/getJson';
import { forgetMe, useNews } from '@/lib/useMe';
import type { ListView } from '@/lib/lists';

type ListSummary = ListView & { total: number; awaiting: number };

// Every list the two of you keep: what is on each, and what is waiting for
// your stars.
export default function ListsPage() {
  const [lists, setLists] = useState<ListSummary[]>([]);
  // What the other person has put on each list since you last opened it.
  const news = useNews();
  const added = (id: string) => news.lists.find((l) => l.id === id)?.count ?? 0;
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      setLists(await getJson<ListSummary[]>('/api/lists'));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

  return (
    <div className="min-h-screen bg-cream-100">
      <AppHeader active="lists" />

      <main className="max-w-3xl mx-auto px-4 py-6 space-y-5">
        {adding ? (
          <ListForm
            onCancel={() => setAdding(false)}
            onSaved={(saved) => {
              // A pinned list changes the menu: ask again on the next page.
              forgetMe();
              window.location.href = `/lists/${saved.id}`;
            }}
          />
        ) : (
          <button
            onClick={() => setAdding(true)}
            className="w-full py-3 rounded-2xl border border-dashed border-warm-500/40
                       text-warm-600 font-medium hover:bg-warm-500/5 transition-colors"
          >
            + Make a list
          </button>
        )}

        {failed && lists.length === 0 ? (
          <LoadFailed />
        ) : loading ? (
          <p className="text-center text-gray-400 animate-pulse font-serif py-16">Loading…</p>
        ) : lists.length === 0 ? (
          <EmptyState message="No lists yet — places to eat, films to watch, anything you are deciding together" />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {lists.map((l) => (
              <a
                key={l.id}
                href={`/lists/${l.id}`}
                className="block bg-white rounded-2xl p-5 shadow-sm border border-gray-100 hover:border-warm-500/50 transition-colors"
              >
                <h2 className="font-serif text-2xl font-semibold text-gray-800 break-words">
                  {l.emoji ? `${l.emoji} ` : ''}
                  {l.title}
                </h2>
                <p className="text-xs text-gray-400 mt-1">
                  {l.total === 0 ? 'Nothing on it yet' : l.total === 1 ? '1 thing' : `${l.total} things`}
                  {l.pinned && <span> · in the menu</span>}
                </p>
                {added(l.id) > 0 && (
                  <p className="mt-3 text-sm text-warm-700 font-medium">
                    {added(l.id)} new since you last looked
                  </p>
                )}
                {l.awaiting > 0 && (
                  <p className="mt-3 text-sm text-warm-700 font-medium">
                    {l.awaiting === 1 ? '1 is waiting for your stars' : `${l.awaiting} are waiting for your stars`}
                  </p>
                )}
              </a>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
