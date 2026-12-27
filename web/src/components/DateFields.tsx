'use client';

import { MAX_DATE_TITLE } from '@/lib/dates';

const inputClass =
  'w-full px-4 py-3 rounded-xl border border-gray-200 bg-white text-gray-800 ' +
  'placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-warm-500/30 ' +
  'focus:border-warm-500 transition-all';

// What is being typed for a shared date, while adding it or changing it.
export type DateDraft = { title: string; date: string; repeats: boolean; note: string };

// The boxes for a shared date. Shared by the add form and the edit form.
export default function DateFields({ draft, onChange }: { draft: DateDraft; onChange: (next: DateDraft) => void }) {
  const choice = (on: boolean) =>
    `flex-1 py-3 rounded-xl font-medium transition-colors ${
      on ? 'bg-warm-600 text-white' : 'bg-cream-50 text-gray-500 border border-gray-200 hover:border-gray-300'
    }`;
  return (
    <>
      <input
        type="text"
        value={draft.title}
        onChange={(e) => onChange({ ...draft, title: e.target.value })}
        placeholder="What is it? — our anniversary, the trip…"
        aria-label="What is it?"
        autoFocus
        maxLength={MAX_DATE_TITLE}
        className={inputClass}
      />

      <input
        type="date"
        value={draft.date}
        onChange={(e) => onChange({ ...draft, date: e.target.value })}
        aria-label="Date"
        className={inputClass}
        required
      />

      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => onChange({ ...draft, repeats: true })}
          aria-pressed={draft.repeats}
          className={choice(draft.repeats)}
        >
          Every year
        </button>
        <button
          type="button"
          onClick={() => onChange({ ...draft, repeats: false })}
          aria-pressed={!draft.repeats}
          className={choice(!draft.repeats)}
        >
          Just once
        </button>
      </div>

      <input
        type="text"
        value={draft.note}
        onChange={(e) => onChange({ ...draft, note: e.target.value })}
        placeholder="A note (optional)"
        aria-label="A note"
        className={inputClass}
      />
    </>
  );
}
