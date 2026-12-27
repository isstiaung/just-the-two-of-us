'use client';

import NewTag from '@/components/NewTag';
import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import EditDate from '../EditDate';
import { PEOPLE } from '@/lib/people';
import { describeDays, ordinal, upcoming } from '@/lib/dates';

export type SharedDateView = {
  id: string;
  title: string;
  date: string;
  repeats: boolean;
  note: string | null;
  createdBy: string | null;
  createdAt: string;
};

export default function DateCard({
  item,
  today,
  onDeleted,
  onEdited,
  compact = false,
  isNew = false,
}: {
  // Added by the other person since you last looked at Dates.
  isNew?: boolean;
  item: SharedDateView;
  today: string;
  onDeleted?: (id: string) => void;
  // Given where the date may be changed (the Dates page): shows Edit.
  onEdited?: (saved: SharedDateView) => void;
  compact?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const u = upcoming(item.date, item.repeats, today);
  const author =
    item.createdBy === 'publisher' || item.createdBy === 'consumer'
      ? PEOPLE[item.createdBy]
      : null;
  const when = format(parseISO(item.date), item.repeats ? 'd MMMM' : 'd MMMM yyyy');
  const isToday = u.daysUntil === 0;

  async function remove() {
    if (!confirm(`Remove “${item.title}”?`)) return;
    const res = await fetch(`/api/dates/${item.id}`, { method: 'DELETE' }).catch(() => null);
    if (!res?.ok) {
      alert('Could not remove that — try again?');
      return;
    }
    onDeleted?.(item.id);
  }

  if (editing && onEdited) {
    return (
      <EditDate
        item={item}
        onCancel={() => setEditing(false)}
        onSaved={(saved) => {
          setEditing(false);
          onEdited(saved);
        }}
      />
    );
  }

  return (
    <div
      className={`bg-white rounded-2xl shadow-sm border flex items-center gap-4 ${
        compact ? 'p-4' : 'p-5'
      } ${isToday ? 'border-warm-500/60 ring-1 ring-warm-500/30' : 'border-gray-100'} ${
        u.past ? 'opacity-60' : ''
      }`}
    >
      <div className="text-center shrink-0 w-14">
        <p className="font-serif text-3xl leading-none text-gray-800">
          {format(parseISO(u.next), 'd')}
        </p>
        <p className="text-xs uppercase tracking-wide text-gray-400 mt-1">
          {format(parseISO(u.next), 'MMM')}
        </p>
      </div>

      <div className="flex-1 min-w-0">
        <h3 className="font-serif text-lg text-gray-800 truncate">{item.title}</h3>
        <p className="text-sm text-warm-600 font-medium">
          {isToday ? (
            item.repeats && u.years ? `Today — the ${ordinal(u.years)}!` : 'Today!'
          ) : (
            <>
              {describeDays(u.daysUntil)}
              {item.repeats && u.years ? (
                <span className="text-gray-400 font-normal"> · the {ordinal(u.years)}</span>
              ) : null}
            </>
          )}
        </p>
        {!compact && (
          <p className="text-xs text-gray-400 mt-1">
            {when}
            {item.repeats ? ' · every year' : ''}
            {item.note ? ` · ${item.note}` : ''}
            {author ? ` · added by ${author}` : ''}
            {isNew && <NewTag className="ml-2" />}
          </p>
        )}
      </div>

      {onEdited && (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="text-gray-300 hover:text-gray-500 transition-colors text-sm shrink-0"
          title="Edit"
          aria-label={`Edit ${item.title}`}
        >
          ✎
        </button>
      )}
      {onDeleted && (
        <button
          onClick={remove}
          className="text-gray-300 hover:text-red-400 transition-colors text-sm shrink-0"
          title="Remove"
        >
          ✕
        </button>
      )}
    </div>
  );
}
