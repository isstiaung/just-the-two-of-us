'use client';

import type { ReactNode } from 'react';
import { LIMITS, labelStyle, type ListView } from '@/lib/lists';

export const inputClass =
  'w-full px-4 py-3 rounded-xl border border-gray-200 bg-white text-gray-800 ' +
  'placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-warm-500/30 ' +
  'focus:border-warm-500 transition-all';

// What is being typed for one thing on a list, while adding it or changing it.
export type ItemDraft = {
  title: string;
  label: string | null;
  fields: Record<string, string>;
  note: string;
};

// The boxes for one thing on a list: its title, the list's labels, the list's
// extra fields and a note. Shared by the add form and the edit form.
export default function ItemFields({
  list,
  draft,
  onChange,
  afterTitle,
}: {
  list: ListView;
  draft: ItemDraft;
  onChange: (next: ItemDraft) => void;
  // Shown right under the title box (the add form points out a repeat there).
  afterTitle?: ReactNode;
}) {
  return (
    <>
      <input
        type="text"
        value={draft.title}
        onChange={(e) => onChange({ ...draft, title: e.target.value })}
        placeholder="What is it?"
        aria-label="What is it?"
        maxLength={LIMITS.itemTitle}
        autoFocus
        className={inputClass}
      />

      {afterTitle}

      {list.labels.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {list.labels.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => onChange({ ...draft, label: draft.label === l ? null : l })}
              aria-pressed={draft.label === l}
              className={`flex-1 min-w-[6rem] py-3 rounded-xl font-medium transition-colors ${
                draft.label === l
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
          value={draft.fields[name] ?? ''}
          onChange={(e) => onChange({ ...draft, fields: { ...draft.fields, [name]: e.target.value } })}
          placeholder={`${name} (optional)`}
          aria-label={name}
          maxLength={LIMITS.value}
          className={inputClass}
        />
      ))}

      <input
        type="text"
        value={draft.note}
        onChange={(e) => onChange({ ...draft, note: e.target.value })}
        placeholder="A note (optional)"
        aria-label="A note"
        maxLength={LIMITS.note}
        className={inputClass}
      />
    </>
  );
}
