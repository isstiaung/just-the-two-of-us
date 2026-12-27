'use client';

import { useCallback, useEffect, useState } from 'react';
import AppHeader from '@/components/AppHeader';
import AddDate from '@/components/AddDate';
import DateCard, { type SharedDateView } from '@/components/consumer/DateCard';
import EmptyState from '@/components/consumer/EmptyState';
import { todayIso, upcoming } from '@/lib/dates';
import { getJson } from '@/lib/getJson';
import LoadFailed from '@/components/LoadFailed';
import { useIsNew } from '@/lib/useSeen';

export default function DatesPage() {
  const [items, setItems] = useState<SharedDateView[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const isNew = useIsNew('dates');
  const today = todayIso();

  const load = useCallback(async () => {
    try {
      setItems(await getJson<SharedDateView[]>('/api/dates'));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await load();
      setLoading(false);
    })();
  }, [load]);

  // Soonest first; one-offs that have passed sink to the bottom.
  const sorted = [...items].sort((a, b) => {
    const ua = upcoming(a.date, a.repeats, today);
    const ub = upcoming(b.date, b.repeats, today);
    if (ua.past !== ub.past) return ua.past ? 1 : -1;
    return ua.past ? ub.daysUntil - ua.daysUntil : ua.daysUntil - ub.daysUntil;
  });

  return (
    <div className="min-h-screen bg-cream-100">
      <AppHeader active="dates" />

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-5">
        <p className="text-sm text-gray-400">The days that matter to the two of you</p>

        <AddDate onAdded={load} />

        {loading ? (
          <p className="text-center text-gray-400 animate-pulse font-serif py-16">
            Loading…
          </p>
        ) : failed && items.length === 0 ? (
          <LoadFailed />
        ) : sorted.length === 0 ? (
          <EmptyState message="No dates yet — start with the one that started it all" />
        ) : (
          <div className="space-y-3">
            {sorted.map((item) => (
              <DateCard
                key={item.id}
                item={item}
                today={today}
                isNew={isNew(item)}
                onDeleted={(id) => setItems((prev) => prev.filter((d) => d.id !== id))}
                onEdited={(saved) => setItems((prev) => prev.map((d) => (d.id === saved.id ? { ...d, ...saved } : d)))}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
