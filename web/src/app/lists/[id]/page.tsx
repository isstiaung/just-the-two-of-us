'use client';

import { use, useCallback, useEffect, useState } from 'react';
import AppHeader from '@/components/AppHeader';
import AddItem from '@/components/AddItem';
import type { EditedItem } from '@/components/EditItem';
import ListForm from '@/components/ListForm';
import ListStats from '@/components/ListStats';
import ItemCard from '@/components/consumer/ItemCard';
import EmptyState from '@/components/consumer/EmptyState';
import LoadFailed from '@/components/LoadFailed';
import { ListPanels } from '@/components/ExtensionSlots';
import { bothLove, matchesSearch, type ItemView, type ListView } from '@/lib/lists';
import { forgetMe, useMeResult } from '@/lib/useMe';
import { getJson, LoadError } from '@/lib/getJson';
import { useIsNew } from '@/lib/useSeen';

// 'all', '★' (what you both love), or one of the list's own labels.
const ALL = 'all';
const LOVED = '★';

type Sort = 'recent' | 'top';

export default function ListPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [list, setList] = useState<ListView | null>(null);
  const [items, setItems] = useState<ItemView[]>([]);
  const me = useMeResult();
  const myRole = me?.role ?? null;
  const isNew = useIsNew(list ? `list:${list.id}` : null);
  const [failed, setFailed] = useState(false);
  const [missing, setMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>(ALL);
  const [sort, setSort] = useState<Sort>('recent');
  const [query, setQuery] = useState('');
  // /lists/<id>?q=words opens with the search box filled in (Search links here).
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get('q');
    if (asked) setQuery(asked);
  }, []);
  const [editing, setEditing] = useState(false);

  // Always load everything on the list — the label filter is applied below,
  // so the stats at the top stay whole no matter which filter is on.
  const load = useCallback(async () => {
    try {
      const data = await getJson<{ list: ListView; items: ItemView[] }>(`/api/lists/${id}`);
      setList(data.list);
      setItems(data.items);
      setFailed(false);
    } catch (e) {
      // A list that is not there is different from one that would not load.
      if (e instanceof LoadError && /404/.test(e.message)) setMissing(true);
      // Keep whatever is already on screen; say so only if there is nothing.
      else setFailed(true);
    }
  }, [id]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await load();
      setLoading(false);
    })();
  }, [load]);

  function handleDeleted(itemId: string) {
    setItems((prev) => prev.filter((i) => i.id !== itemId));
  }

  // An edit changes what the card says, never its stars or comments.
  function handleEdited(saved: EditedItem) {
    setItems((prev) =>
      prev.map((i) =>
        i.id === saved.id
          ? { ...i, title: saved.title, label: saved.label, note: saved.note, fields: saved.fields }
          : i
      )
    );
  }

  // Rating something unlocks it, so keep the list in step for the stats and sort.
  function handleVoted(itemId: string, votes: Record<string, number>, avg: number | null) {
    setItems((prev) => prev.map((i) => (i.id === itemId ? { ...i, votes, avg, revealed: true } : i)));
  }

  function handleTicked(itemId: string, doneAt: string | null, doneBy: string | null) {
    setItems((prev) => prev.map((i) => (i.id === itemId ? { ...i, doneAt, doneBy } : i)));
  }

  async function removeList() {
    if (!list || !confirm(`Remove the whole “${list.title}” list? It goes to the Trash.`)) return;
    const res = await fetch(`/api/lists/${list.id}`, { method: 'DELETE' }).catch(() => null);
    if (!res?.ok) {
      alert('Could not remove that — try again?');
      return;
    }
    forgetMe();
    window.location.href = '/lists';
  }

  const lovedCount = items.filter(bothLove).length;
  const filters = list ? [ALL, ...list.labels, ...(list.stars ? [LOVED] : [])] : [ALL];

  const filtered =
    filter === ALL ? items : filter === LOVED ? items.filter(bothLove) : items.filter((i) => i.label === filter);
  const visible = query.trim() ? filtered.filter((i) => matchesSearch(i, query)) : filtered;

  const sorted =
    sort === 'top'
      ? [...visible].sort((a, b) => {
          // What you can see the stars on sorts by average; on a blind list
          // the still-hidden ones keep their recent order underneath.
          if (a.revealed !== b.revealed) return a.revealed ? -1 : 1;
          if (!a.revealed) return 0;
          return (b.avg ?? 0) - (a.avg ?? 0);
        })
      : visible;
  // On a list with checkboxes, what is ticked off sinks below what is not.
  const shown = list?.ticks ? [...sorted.filter((i) => !i.doneAt), ...sorted.filter((i) => i.doneAt)] : sorted;
  const doneCount = list?.ticks ? items.filter((i) => i.doneAt).length : 0;

  return (
    <div className="min-h-screen bg-cream-100">
      <AppHeader active={`list:${id}`} />

      <main className="max-w-3xl mx-auto px-4 py-6 space-y-5">
        {missing ? (
          <EmptyState message="That list is not here any more — it may be in the Trash" />
        ) : (failed && !list) || me === null ? (
          <LoadFailed />
        ) : loading || !myRole || !list ? (
          <p className="text-center text-gray-400 animate-pulse font-serif py-16">Loading…</p>
        ) : (
          <>
            <div className="flex items-baseline justify-between gap-3">
              <h1 className="font-serif text-2xl text-gray-800 min-w-0 break-words">
                {list.emoji ? `${list.emoji} ` : ''}
                {list.title}
              </h1>
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                className="text-xs text-gray-400 hover:text-gray-600 transition-colors shrink-0"
              >
                {editing ? 'Close' : 'List settings'}
              </button>
            </div>

            {editing && (
              <div className="space-y-2">
                <ListForm
                  list={list}
                  onCancel={() => setEditing(false)}
                  onSaved={(saved) => {
                    setList(saved);
                    setEditing(false);
                    if (!filters.includes(filter)) setFilter(ALL);
                    // The menu shows pinned lists by title: ask again.
                    forgetMe();
                    load();
                  }}
                />
                <button
                  type="button"
                  onClick={removeList}
                  className="text-xs text-gray-400 hover:text-red-500 transition-colors"
                >
                  Remove this list
                </button>
              </div>
            )}

            <AddItem list={list} existing={items} onAdded={load} />

            {items.length > 0 && <ListStats list={list} items={items} myRole={myRole} />}

            <ListPanels list={list} items={items} myRole={myRole} />

            {/* Search */}
            {items.length > 0 && (
              <div className="relative">
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Search ${list.title}…`}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 bg-white text-gray-800
                             placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-warm-500/30
                             focus:border-warm-500 transition-all text-sm"
                  aria-label={`Search ${list.title}`}
                />
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-sm pointer-events-none">
                  ⌕
                </span>
              </div>
            )}

            {/* Filters + sort */}
            {(filters.length > 1 || list.stars) && (
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex gap-2 flex-wrap">
                  {filters.length > 1 &&
                    filters.map((f) => (
                      <button
                        key={f}
                        onClick={() => setFilter(f)}
                        className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
                          filter === f
                            ? 'bg-warm-600 text-white'
                            : 'bg-white text-gray-500 border border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        {f === ALL ? 'All' : f === LOVED ? '★ Both love' : f}
                        {f === LOVED && lovedCount > 0 && (
                          <span className={filter === f ? 'text-white/70' : 'text-gray-400'}> {lovedCount}</span>
                        )}
                      </button>
                    ))}
                </div>

                {list.stars && (
                  <button
                    onClick={() => setSort((s) => (s === 'recent' ? 'top' : 'recent'))}
                    className="text-xs text-gray-400 hover:text-gray-600 transition-colors"
                  >
                    {sort === 'recent' ? 'Sort: Recent' : 'Sort: Top rated'}
                  </button>
                )}
              </div>
            )}

            {items.length > 0 && filter === ALL && list.labels.length > 0 && (
              <p className="text-xs text-gray-400">
                {list.labels.map((l) => `${items.filter((i) => i.label === l).length} ${l}`).join(' · ')}
              </p>
            )}

            {list.ticks && items.length > 0 && (
              <p className="text-xs text-gray-400">
                {doneCount} of {items.length} ticked off
              </p>
            )}

            {shown.length === 0 ? (
              <EmptyState
                message={
                  query.trim()
                    ? `Nothing matches “${query.trim()}”`
                    : filter === LOVED
                      ? 'Nothing you both love yet — keep rating, it will come'
                      : 'Nothing here yet — add the first one'
                }
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {shown.map((item) => (
                  <ItemCard
                    key={item.id}
                    list={list}
                    item={item}
                    isNew={isNew(item)}
                    myRole={myRole}
                    extras
                    onDeleted={handleDeleted}
                    onEdited={handleEdited}
                    onVoted={handleVoted}
                    onTicked={handleTicked}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
