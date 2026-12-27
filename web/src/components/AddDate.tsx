'use client';

import { useState } from 'react';
import { todayIso } from '@/lib/dates';
import DateFields, { type DateDraft } from './DateFields';

export default function AddDate({ onAdded }: { onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const blank = (): DateDraft => ({ title: '', date: todayIso(), repeats: true, note: '' });
  const [draft, setDraft] = useState<DateDraft>(blank);
  const { title, date, repeats, note } = draft;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function reset() {
    setDraft(blank());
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
      <DateFields draft={draft} onChange={setDraft} />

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
