'use client';

import { useState } from 'react';
import ItemFields, { type ItemDraft } from './ItemFields';
import type { ItemView, ListView } from '@/lib/lists';

// What an edit sends back: the parts of an item that can be changed.
export type EditedItem = Pick<ItemView, 'id' | 'title' | 'label' | 'note' | 'fields'>;

// Change what one thing on a list says. Its stars and comments are not touched.
export default function EditItem({
  list,
  item,
  onSaved,
  onCancel,
}: {
  list: ListView;
  item: ItemView;
  onSaved: (saved: EditedItem) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<ItemDraft>({
    title: item.title,
    label: item.label,
    fields: { ...item.fields },
    note: item.note ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.title.trim()) return;
    setSaving(true);
    setError('');
    try {
      const res = await fetch(`/api/items/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: draft.title.trim(),
          label: draft.label,
          note: draft.note || null,
          // Every one of the list's fields is sent, so an emptied box clears it.
          fields: Object.fromEntries(list.fields.map((name) => [name, draft.fields[name] ?? ''])),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || 'Could not save that — try again?');
      }
      onSaved(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong — try again?');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-3 h-full">
      <ItemFields list={list} draft={draft} onChange={setDraft} />

      {error && (
        <p className="text-sm text-red-500" role="alert">
          {error}
        </p>
      )}

      <div className="flex gap-2 pt-1">
        <button
          type="submit"
          disabled={saving || !draft.title.trim()}
          className="flex-1 py-3 rounded-xl bg-warm-600 text-white font-medium
                     hover:bg-warm-700 disabled:opacity-50 disabled:cursor-not-allowed
                     transition-colors"
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={onCancel}
          className="px-5 py-3 rounded-xl text-gray-500 hover:text-gray-700 transition-colors
                     disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
