'use client';

import { useState } from 'react';
import SaveCancel from './SaveCancel';
import { isWebLink } from '@/lib/songEmbed';
import type { Entry } from '@/lib/schema';

const inputClass =
  'w-full px-4 py-3 rounded-xl border border-gray-200 bg-white text-gray-800 ' +
  'placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-warm-500/30 ' +
  'focus:border-warm-500 transition-all';

// Change the words of a moment (its caption) or of a song (its link and the
// line under it). Shown inside the card, in place of the words themselves.
export default function EditWords({
  entry,
  caption,
  onSaved,
  onCancel,
}: {
  entry: Pick<Entry, 'id' | 'channel' | 'contentType' | 'content' | 'note'>;
  // What the card is showing as the moment's caption (early rows keep a
  // placeholder in `content` that is never printed).
  caption?: string | null;
  onSaved: (saved: { content: string; note: string | null }) => void;
  onCancel: () => void;
}) {
  const song = entry.channel === 'jukebox';
  const [content, setContent] = useState(song ? entry.content : (caption ?? ''));
  const [note, setNote] = useState(entry.note ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // A moment that is only words cannot be left with none.
  const needsWords = song || entry.contentType === 'text';

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (needsWords && !content.trim()) return;
    if (song && !isWebLink(content)) {
      setError('That doesn’t look like a link — paste the share link from Spotify, YouTube, or Apple Music.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await fetch(`/api/entries/${entry.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        // A moment's second line is a leftover from early rows: left as it is.
        body: JSON.stringify(song ? { content: content.trim(), note: note || null } : { content: content.trim() }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || 'Could not save that — try again?');
      }
      const saved = await res.json();
      onSaved({ content: saved.content, note: saved.note ?? null });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong — try again?');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {song ? (
        <>
          <input
            type="url"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Paste a Spotify, YouTube, or Apple Music link"
            aria-label="Link"
            autoFocus
            className={inputClass}
          />
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Why this song? (optional)"
            aria-label="Why this song?"
            className={inputClass}
          />
        </>
      ) : (
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={needsWords ? 'What did you notice?' : 'A caption (optional)'}
          aria-label="Caption"
          autoFocus
          rows={3}
          className={`${inputClass} resize-none`}
        />
      )}
      <SaveCancel saving={saving} error={error} disabled={needsWords && !content.trim()} onCancel={onCancel} />
    </form>
  );
}
