'use client';

import { useState } from 'react';
import { PEOPLE } from '@/lib/people';
import ItemFields, { type ItemDraft } from './ItemFields';
import { sameTitle, type ItemView, type ListView } from '@/lib/lists';

export default function AddItem({
  list,
  existing = [],
  onAdded,
}: {
  list: ListView;
  // Everything already on the list, so a repeat can be pointed out as you type.
  existing?: Pick<ItemView, 'title' | 'label' | 'createdBy'>[];
  onAdded: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ItemDraft>({
    title: '',
    label: list.labels[0] ?? null,
    fields: {},
    note: '',
  });
  const { title, label, fields, note } = draft;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const duplicate = title.trim() ? (existing.find((i) => sameTitle(i.title, title)) ?? null) : null;
  const duplicateBy =
    duplicate?.createdBy === 'publisher' || duplicate?.createdBy === 'consumer'
      ? PEOPLE[duplicate.createdBy]
      : null;

  function reset() {
    // The label stays as it was picked: the next thing is often the same kind.
    setDraft((d) => ({ ...d, title: '', fields: {}, note: '' }));
    setError('');
    setOpen(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setError('');
    try {
      const res = await fetch(`/api/lists/${list.id}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim(), label, note: note || null, fields }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || 'Could not add that — try again?');
      }
      reset();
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
        + Add to {list.title}
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-3">
      <ItemFields
        list={list}
        draft={draft}
        onChange={setDraft}
        afterTitle={
          duplicate && (
            <p className="text-sm text-warm-700 bg-warm-500/10 rounded-xl px-4 py-2.5" role="alert">
              <span className="font-medium">{duplicate.title}</span> is already on the list
              {duplicate.label ? ` (${duplicate.label})` : ''}
              {duplicateBy ? `, added by ${duplicateBy}` : ''}.
            </p>
          )
        }
      />

      {error && (
        <p className="text-sm text-red-500" role="alert">
          {error}
        </p>
      )}

      <div className="flex gap-2 pt-1">
        <button
          type="submit"
          disabled={saving || !title.trim()}
          className="flex-1 py-3 rounded-xl bg-warm-600 text-white font-medium
                     hover:bg-warm-700 disabled:opacity-50 disabled:cursor-not-allowed
                     transition-colors"
        >
          {saving ? 'Adding…' : duplicate ? 'Add anyway' : 'Add'}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={reset}
          className="px-5 py-3 rounded-xl text-gray-500 hover:text-gray-700 transition-colors
                     disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
