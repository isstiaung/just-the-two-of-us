'use client';

import { useEffect, useState, useCallback } from 'react';
import AppHeader from '@/components/AppHeader';
import AddSong from '@/components/AddSong';
import SongCard, { type SongEntry } from '@/components/consumer/SongCard';
import EmptyState from '@/components/consumer/EmptyState';
import { useMe } from '@/lib/useMe';
import { getJson } from '@/lib/getJson';
import LoadFailed from '@/components/LoadFailed';
import { useIsNew } from '@/lib/useSeen';

export default function SongsPage() {
  const [songs, setSongs] = useState<SongEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const myRole = useMe();
  const isNew = useIsNew('jukebox');

  const load = useCallback(async () => {
    try {
      setSongs(await getJson<SongEntry[]>('/api/feed/jukebox'));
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

  function handleDeleted(id: string) {
    setSongs((prev) => prev.filter((e) => e.id !== id));
  }

  return (
    <div className="min-h-screen bg-cream-100">
      <AppHeader active="songs" />

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-5">
        <p className="text-sm text-gray-400">A playlist you build together</p>

        <AddSong onAdded={load} />

        {loading ? (
          <p className="text-center text-gray-400 animate-pulse font-serif py-16">
            Loading…
          </p>
        ) : failed && songs.length === 0 ? (
          <LoadFailed />
        ) : songs.length === 0 ? (
          <EmptyState message="No songs yet — add the first one 🎵" />
        ) : (
          <div className="space-y-4">
            {songs.map((entry) => (
              <SongCard key={entry.id} entry={entry} myRole={myRole} onDeleted={handleDeleted} isNew={isNew(entry)}
                onEdited={(saved) => setSongs((prev) => prev.map((s) => (s.id === saved.id ? saved : s)))}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
