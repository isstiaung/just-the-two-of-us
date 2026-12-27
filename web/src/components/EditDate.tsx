'use client';

import { useState } from 'react';
import DateFields, { type DateDraft } from './DateFields';
import SaveCancel from './SaveCancel';
import type { SharedDateView } from './consumer/DateCard';

// Change a shared date: its title, the day, yearly or once, the note.
export default function EditDate({
  item,
  onSaved,
  onCancel,
}: {
  item: SharedDateView;
  onSaved: (saved: SharedDateView) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<DateDraft>({
    title: item.title,
    date: item.date,
    repeats: item.repeats,
    note: item.note ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.title.trim() || !draft.date) return;
    setSaving(true);
    setError('');
    try {
      const res = await fetch(`/api/dates/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: draft.title.trim(), date: draft.date, repeats: draft.repeats, note: draft.note || null }),
      });
      if (!res.ok) throw new Error('Could not save that — try again?');
      onSaved(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong — try again?');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-3">
      <DateFields draft={draft} onChange={setDraft} />
      <SaveCancel saving={saving} error={error} disabled={!draft.title.trim() || !draft.date} onCancel={onCancel} />
    </form>
  );
}
