'use client';

import { useState } from 'react';
import { LIMITS, PRESETS, splitList, type ListView, type Preset } from '@/lib/lists';

const inputClass =
  'w-full px-4 py-3 rounded-xl border border-gray-200 bg-white text-gray-800 ' +
  'placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-warm-500/30 ' +
  'focus:border-warm-500 transition-all';

function Toggle({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="flex items-start gap-3 text-sm text-gray-700 cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 rounded border-gray-300 text-warm-600 focus:ring-warm-500/40"
      />
      <span>{children}</span>
    </label>
  );
}

// The form for a list's settings: making a new one (with a few starting
// points to pick from) or changing one that exists.
export default function ListForm({
  list,
  onSaved,
  onCancel,
}: {
  // The list being changed; leave out to make a new one.
  list?: ListView;
  onSaved: (list: ListView) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(list?.title ?? '');
  const [emoji, setEmoji] = useState(list?.emoji ?? '');
  const [labels, setLabels] = useState((list?.labels ?? []).join(', '));
  const [fields, setFields] = useState((list?.fields ?? []).join(', '));
  const [stars, setStars] = useState(list?.stars ?? true);
  const [blind, setBlind] = useState(list?.blind ?? true);
  const [pinned, setPinned] = useState(list?.pinned ?? false);
  const [ticks, setTicks] = useState(list?.ticks ?? false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function start(preset: Preset) {
    setTitle(preset.title);
    setEmoji(preset.emoji ?? '');
    setLabels(preset.labels.join(', '));
    setFields(preset.fields.join(', '));
    setStars(preset.stars);
    setBlind(preset.blind);
    setTicks(preset.ticks);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setError('');
    try {
      const res = await fetch(list ? `/api/lists/${list.id}` : '/api/lists', {
        method: list ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          emoji: emoji.trim() || null,
          labels: splitList(labels, LIMITS.labels, LIMITS.label),
          fields: splitList(fields, LIMITS.fields, LIMITS.field),
          stars,
          blind: stars && blind,
          pinned,
          ticks,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not save that — try again?');
      onSaved(data as ListView);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong — try again?');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-3">
      {!list && (
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.title || 'blank'}
              type="button"
              onClick={() => start(p)}
              className="px-3 py-1.5 rounded-full text-sm bg-cream-50 text-gray-600 border border-gray-200
                         hover:border-gray-300 transition-colors"
            >
              {p.emoji ? `${p.emoji} ` : ''}
              {p.title || 'Start from nothing'}
            </button>
          ))}
        </div>
      )}

      <div className="flex gap-2">
        <input
          type="text"
          value={emoji}
          onChange={(e) => setEmoji(e.target.value)}
          placeholder="✨"
          aria-label="Emoji (optional)"
          maxLength={LIMITS.emoji}
          className={`${inputClass} w-16 text-center px-2`}
        />
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What is this a list of?"
          aria-label="Title"
          maxLength={LIMITS.title}
          autoFocus={!list}
          className={inputClass}
        />
      </div>

      <input
        type="text"
        value={labels}
        onChange={(e) => setLabels(e.target.value)}
        placeholder="Labels, separated by commas (optional)"
        aria-label="Labels"
        className={inputClass}
      />
      <input
        type="text"
        value={fields}
        onChange={(e) => setFields(e.target.value)}
        placeholder="Extra things to note on each, separated by commas (optional)"
        aria-label="Extra fields"
        className={inputClass}
      />

      <div className="space-y-2 pt-1">
        <Toggle checked={stars} onChange={setStars}>
          Each of you rates things with stars
        </Toggle>
        {stars && (
          <Toggle checked={blind} onChange={setBlind}>
            Keep the other person’s stars hidden until you have rated it yourself
          </Toggle>
        )}
        <Toggle checked={ticks} onChange={setTicks}>
          Tick things off when they are done
        </Toggle>
        <Toggle checked={pinned} onChange={setPinned}>
          Show it in the menu
        </Toggle>
      </div>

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
          {saving ? 'Saving…' : list ? 'Save' : 'Make the list'}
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
