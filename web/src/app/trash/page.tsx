'use client';

import { useEffect, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import type { Entry } from '@/lib/schema';
import AppHeader from '@/components/AppHeader';
import EmptyState from '@/components/consumer/EmptyState';
import { PEOPLE } from '@/lib/people';
import { momentCaption } from '@/lib/moments';
import { getJson } from '@/lib/getJson';
import LoadFailed from '@/components/LoadFailed';
import type { SharedDateView } from '@/components/consumer/DateCard';

type BinnedDate = SharedDateView & { deletedAt: string | null };
import type { ListView } from '@/lib/lists';

type BinnedItem = { id: string; title: string; label: string | null; listTitle: string | null; createdBy: string | null; deletedAt: string | null };

const SECTION: Record<Entry['channel'], string> = {
  noticing: 'Moment',
  jukebox: 'Song',
};

function summary(entry: Entry): string {
  if (entry.channel === 'jukebox') return entry.note || entry.content;
  const { caption, note } = momentCaption(entry);
  if (entry.contentType === 'photo') return caption || note || 'A photo';
  if (entry.contentType === 'voice') return caption || note || 'A voice note';
  return entry.content;
}

export default function TrashPage() {
  const [items, setItems] = useState<Entry[]>([]);
  const [dates, setDates] = useState<BinnedDate[]>([]);
  const [lists, setLists] = useState<ListView[]>([]);
  const [listItems, setListItems] = useState<BinnedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    Promise.all([
      getJson<Entry[]>('/api/trash').then(setItems),
      getJson<BinnedDate[]>('/api/dates?deleted=1').then(setDates),
      getJson<ListView[]>('/api/lists?deleted=1').then(setLists),
      getJson<BinnedItem[]>('/api/items?deleted=1').then(setListItems),
    ])
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, []);

  async function restoreList(id: string) {
    const res = await fetch(`/api/lists/${id}/restore`, { method: 'POST' }).catch(() => null);
    if (!res?.ok) {
      alert('Could not bring that back — try again?');
      return;
    }
    setLists((prev) => prev.filter((l) => l.id !== id));
  }

  async function restoreItem(id: string) {
    const res = await fetch(`/api/items/${id}/restore`, { method: 'POST' }).catch(() => null);
    if (!res?.ok) {
      alert('Could not bring that back — try again?');
      return;
    }
    setListItems((prev) => prev.filter((i) => i.id !== id));
  }

  async function restore(id: string) {
    const res = await fetch(`/api/entries/${id}/restore`, { method: 'POST' }).catch(() => null);
    if (!res?.ok) {
      alert('Could not bring that back — try again?');
      return;
    }
    setItems((prev) => prev.filter((e) => e.id !== id));
  }

  async function restoreDate(id: string) {
    const res = await fetch(`/api/dates/${id}/restore`, { method: 'POST' }).catch(() => null);
    if (!res?.ok) {
      alert('Could not bring that back — try again?');
      return;
    }
    setDates((prev) => prev.filter((d) => d.id !== id));
  }

  return (
    <div className="min-h-screen bg-cream-100">
      <AppHeader active="trash" />

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-5">
        <p className="text-sm text-gray-400">
          Anything either of you removed. Nothing is ever gone for good — bring it back any time.
        </p>

        {loading ? (
          <p className="text-center text-gray-400 animate-pulse font-serif py-16">
            Loading…
          </p>
        ) : failed ? (
          <LoadFailed />
        ) : items.length === 0 && dates.length === 0 && lists.length === 0 && listItems.length === 0 ? (
          <EmptyState message="Nothing in the trash" />
        ) : (
          <div className="space-y-3">
            {lists.map((l) => (
              <div
                key={l.id}
                className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 flex items-center gap-4"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-gray-400">List</p>
                  <p className="font-serif text-lg text-gray-800 truncate">
                    {l.emoji ? `${l.emoji} ` : ''}
                    {l.title}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    {l.deletedAt
                      ? `removed ${formatDistanceToNow(new Date(l.deletedAt), { addSuffix: true })}`
                      : ''}
                  </p>
                </div>
                <button
                  onClick={() => restoreList(l.id)}
                  className="shrink-0 rounded-full border border-warm-500/50 px-4 py-1.5 text-sm
                             text-warm-600 hover:bg-warm-500/10 transition-colors"
                >
                  Restore
                </button>
              </div>
            ))}
            {listItems.map((i) => {
              const author =
                i.createdBy === 'publisher' || i.createdBy === 'consumer' ? PEOPLE[i.createdBy] : null;
              return (
                <div
                  key={i.id}
                  className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 flex items-center gap-4"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-gray-400">
                      {i.listTitle ?? 'List'}
                      {i.label && <span> · {i.label}</span>}
                    </p>
                    <p className="font-serif text-lg text-gray-800 truncate">{i.title}</p>
                    <p className="text-xs text-gray-400 mt-1">
                      {author ? `Added by ${author} · ` : ''}
                      {i.deletedAt
                        ? `removed ${formatDistanceToNow(new Date(i.deletedAt), { addSuffix: true })}`
                        : ''}
                    </p>
                  </div>
                  <button
                    onClick={() => restoreItem(i.id)}
                    className="shrink-0 rounded-full border border-warm-500/50 px-4 py-1.5 text-sm
                               text-warm-600 hover:bg-warm-500/10 transition-colors"
                  >
                    Restore
                  </button>
                </div>
              );
            })}
            {dates.map((d) => (
              <div
                key={d.id}
                className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 flex items-center gap-4"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-gray-400">Date</p>
                  <p className="font-serif text-lg text-gray-800 truncate">{d.title}</p>
                  <p className="text-xs text-gray-400 mt-1">
                    {d.date}
                    {d.deletedAt
                      ? ` · removed ${formatDistanceToNow(new Date(d.deletedAt), { addSuffix: true })}`
                      : ''}
                  </p>
                </div>
                <button
                  onClick={() => restoreDate(d.id)}
                  className="shrink-0 rounded-full border border-warm-500/50 px-4 py-1.5 text-sm
                             text-warm-600 hover:bg-warm-500/10 transition-colors"
                >
                  Restore
                </button>
              </div>
            ))}
            {items.map((entry) => {
              const author =
                entry.createdBy === 'publisher' || entry.createdBy === 'consumer'
                  ? PEOPLE[entry.createdBy]
                  : null;
              const removedAgo = entry.deletedAt
                ? formatDistanceToNow(new Date(entry.deletedAt), { addSuffix: true })
                : '';
              return (
                <div
                  key={entry.id}
                  className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 flex items-center gap-4"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-gray-400">
                      {SECTION[entry.channel]}
                    </p>
                    <p className="font-serif text-lg text-gray-800 truncate">
                      {summary(entry)}
                    </p>
                    <p className="text-xs text-gray-400 mt-1">
                      {author ? `Added by ${author} · ` : ''}removed {removedAgo}
                    </p>
                  </div>
                  <button
                    onClick={() => restore(entry.id)}
                    className="shrink-0 rounded-full border border-warm-500/50 px-4 py-1.5 text-sm
                               text-warm-600 hover:bg-warm-500/10 transition-colors"
                  >
                    Restore
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
