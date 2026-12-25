'use client';

import { useState } from 'react';
import { PEOPLE } from '@/lib/people';
import { LIMITS, labelStyle, sameTitle, type ItemView, type ListView } from '@/lib/lists';

const inputClass =
  'w-full px-4 py-3 rounded-xl border border-gray-200 bg-white text-gray-800 ' +
  'placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-warm-500/30 ' +
  'focus:border-warm-500 transition-all';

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
  const [title, setTitle] = useState('');
  const [label, setLabel] = useState<string | null>(list.labels[0] ?? null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const duplicate = title.trim() ? (existing.find((i) => sameTitle(i.title, title)) ?? null) : null;
  const duplicateBy =
    duplicate?.createdBy === 'publisher' || duplicate?.createdBy === 'consumer'
      ? PEOPLE[duplicate.createdBy]
      : null;

  function reset() {
    setTitle('');
    setFields({});
    setNote('');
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
      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="What is it?"
        maxLength={LIMITS.itemTitle}
        autoFocus
        className={inputClass}
      />

      {duplicate && (
        <p className="text-sm text-warm-700 bg-warm-500/10 rounded-xl px-4 py-2.5" role="alert">
          <span className="font-medium">{duplicate.title}</span> is already on the list
          {duplicate.label ? ` (${duplicate.label})` : ''}
          {duplicateBy ? `, added by ${duplicateBy}` : ''}.
        </p>
      )}

      {list.labels.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {list.labels.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLabel(label === l ? null : l)}
              aria-pressed={label === l}
              className={`flex-1 min-w-[6rem] py-3 rounded-xl font-medium transition-colors ${
                label === l
                  ? labelStyle(list.labels, l).solid
                  : 'bg-cream-50 text-gray-500 border border-gray-200 hover:border-gray-300'
              }`}
            >
              {l}
            </button>
          ))}
        </div>
      )}

      {list.fields.map((name) => (
        <input
          key={name}
          type="text"
          value={fields[name] ?? ''}
          onChange={(e) => setFields((f) => ({ ...f, [name]: e.target.value }))}
          placeholder={`${name} (optional)`}
          aria-label={name}
          maxLength={LIMITS.value}
          className={inputClass}
        />
      ))}

      <input
        type="text"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="A note (optional)"
        maxLength={LIMITS.note}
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
