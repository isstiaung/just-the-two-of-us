'use client';

import { useState } from 'react';
import { todayIso } from '@/lib/dates';

const inputClass =
  'w-full px-4 py-3 rounded-xl border border-gray-200 bg-white text-gray-800 ' +
  'placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-warm-500/30 ' +
  'focus:border-warm-500 transition-all';

export default function AddDate({ onAdded }: { onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayIso());
  const [repeats, setRepeats] = useState(true);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function reset() {
    setTitle('');
    setDate(todayIso());
    setRepeats(true);
    setNote('');
    setError('');
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !date) return;
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/dates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim(), date, repeats, note: note || null }),
      });
      if (!res.ok) throw new Error('Could not add that date — try again?');
      reset();
      setOpen(false);
      onAdded();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong — try again?');
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full py-3 rounded-2xl border border-dashed border-warm-500/40
                   text-warm-600 font-medium hover:bg-warm-500/5 transition-colors"
      >
        + Add a date
      </button>
    );
  }

  return (
    <form
      onSubmit={submit}
      className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-3"
    >
      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="What is it? — our anniversary, the trip…"
        autoFocus
        maxLength={120}
        className={inputClass}
      />

      <input
        type="date"
        value={date}
        onChange={(e) => setDate(e.target.value)}
        className={inputClass}
        required
      />

      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => setRepeats(true)}
          className={`flex-1 py-3 rounded-xl font-medium transition-colors ${
            repeats
              ? 'bg-warm-600 text-white'
              : 'bg-cream-50 text-gray-500 border border-gray-200 hover:border-gray-300'
          }`}
        >
          Every year
        </button>
        <button
          type="button"
          onClick={() => setRepeats(false)}
          className={`flex-1 py-3 rounded-xl font-medium transition-colors ${
            !repeats
              ? 'bg-warm-600 text-white'
              : 'bg-cream-50 text-gray-500 border border-gray-200 hover:border-gray-300'
          }`}
        >
          Just once
        </button>
      </div>

      <input
        type="text"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="A note (optional)"
        className={inputClass}
      />

      {error && (
        <p className="text-sm text-red-500" role="alert">
          {error}
        </p>
      )}

      <div className="flex gap-2 pt-1">
        <button
          type="submit"
          disabled={saving || !title.trim() || !date}
          className="flex-1 py-3 rounded-xl bg-warm-600 text-white font-medium
                     hover:bg-warm-700 disabled:opacity-50 disabled:cursor-not-allowed
                     transition-colors"
        >
          {saving ? 'Adding…' : 'Add date'}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => {
            reset();
            setOpen(false);
          }}
          className="px-5 py-3 rounded-xl text-gray-500 hover:text-gray-700 transition-colors
                     disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
