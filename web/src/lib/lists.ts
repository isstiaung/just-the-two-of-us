// What a list and an item look like once they leave the server, and the rules
// both sides share. Nothing here may import the database (see lib/shared.ts).

export type ListView = {
  id: string;
  title: string;
  emoji: string | null;
  // The labels an item can carry (at most one each), e.g. "want to go" / "been".
  labels: string[];
  // Extra things to note on every item, e.g. "Area", "Link".
  fields: string[];
  // Each person rates items 1-5.
  stars: boolean;
  // The other person's stars stay hidden until you have rated the item too.
  blind: boolean;
  // Shown in the menu under its own title.
  pinned: boolean;
  // Each item has a checkbox: one tick, shared by both people.
  ticks: boolean;
  createdBy: string | null;
  createdAt: string;
  deletedAt?: string | null;
};

export type ItemView = {
  id: string;
  listId: string;
  title: string;
  label: string | null;
  note: string | null;
  fields: Record<string, string>;
  // On a list with checkboxes: when it was ticked off and by whom, or null.
  doneAt?: string | null;
  doneBy?: string | null;
  createdBy: string | null;
  createdAt: string;
  deletedAt?: string | null;
  votes: Record<string, number>;
  avg: number | null;
  // False until you have rated it yourself, on a blind list: the other
  // person's stars and the average are withheld by the server until then.
  revealed: boolean;
  theyRated: boolean;
  commentCount?: number;
};

export const LIMITS = {
  title: 80,
  emoji: 8,
  labels: 8,
  label: 24,
  fields: 6,
  field: 30,
  itemTitle: 120,
  note: 500,
  value: 300,
} as const;

// Starting points offered when making a list. A preset is only a filled-in
// form: nothing about a list depends on which one it started from.
export type Preset = Pick<ListView, 'title' | 'emoji' | 'labels' | 'fields' | 'stars' | 'blind' | 'ticks'>;
export const PRESETS: Preset[] = [
  { title: 'Places to eat', emoji: '🍜', labels: ['want to go', 'been'], fields: ['Area', 'Link'], stars: true, blind: false, ticks: false },
  { title: 'Films and shows', emoji: '🎬', labels: ['film', 'series'], fields: ['Where to watch'], stars: true, blind: true, ticks: false },
  { title: 'Trips', emoji: '🧭', labels: ['someday', 'planning', 'done'], fields: ['When', 'Link'], stars: true, blind: true, ticks: false },
  { title: 'Shopping', emoji: '🛒', labels: [], fields: [], stars: false, blind: false, ticks: true },
  { title: '', emoji: null, labels: [], fields: [], stars: true, blind: true, ticks: false },
];

// "a, b ,, c" -> ['a', 'b', 'c'], trimmed, no repeats, cut to the limits.
export function splitList(text: string, max: number, maxLength: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of text.split(',')) {
    const value = part.trim().slice(0, maxLength);
    const key = value.toLowerCase();
    if (!value || seen.has(key)) continue;
    seen.add(key);
    out.push(value);
    if (out.length === max) break;
  }
  return out;
}

type Rated = { revealed: boolean; votes: Record<string, number> };

// Shortlist rule: both of you rated it, and both gave 4 or 5. Only ever true
// for a revealed item, since on a blind list the other person's stars are
// withheld until you have rated it yourself.
export function bothLove(item: Rated): boolean {
  const ratings = Object.values(item.votes ?? {});
  return item.revealed && ratings.length === 2 && ratings.every((r) => r >= 4);
}

type Searchable = Pick<ItemView, 'title'> & Partial<Pick<ItemView, 'note' | 'label' | 'fields'>>;

// Case- and accent-insensitive "contains" across the title, the note, the
// label and every extra field. Every word in the query has to match.
export function matchesSearch(item: Searchable, query: string): boolean {
  return matchesWords([item.title, item.note, item.label, ...Object.values(item.fields ?? {})], query);
}

// The same test over any pieces of text: every word of the query is in one of
// them, whatever its case or accents. An empty query matches everything.
export function matchesWords(texts: (string | null | undefined)[], query: string): boolean {
  const words = normalise(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = normalise(texts.filter(Boolean).join(' '));
  return words.every((w) => haystack.includes(w));
}

function normalise(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

// The same thing typed twice, ignoring case, accents and surrounding spaces.
export function sameTitle(a: string, b: string): boolean {
  return normalise(a.trim()) === normalise(b.trim());
}

// A typed value that is a web link is shown as one.
export function asLink(value: string): string | null {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

// Labels get a colour by their place in the list's label order, so the first
// label is always the same colour everywhere it shows.
const LABEL_STYLES = [
  { chip: 'bg-pink-50 text-pink-600', solid: 'bg-pink-500 text-white', text: 'text-pink-500' },
  { chip: 'bg-blue-50 text-blue-600', solid: 'bg-blue-500 text-white', text: 'text-blue-500' },
  { chip: 'bg-amber-50 text-amber-700', solid: 'bg-amber-500 text-white', text: 'text-amber-600' },
  { chip: 'bg-emerald-50 text-emerald-700', solid: 'bg-emerald-500 text-white', text: 'text-emerald-600' },
  { chip: 'bg-violet-50 text-violet-700', solid: 'bg-violet-500 text-white', text: 'text-violet-600' },
] as const;
const PLAIN_LABEL = { chip: 'bg-cream-50 text-gray-700', solid: 'bg-gray-500 text-white', text: 'text-gray-500' };

export function labelStyle(labels: string[], label: string | null) {
  const at = label == null ? -1 : labels.indexOf(label);
  return at === -1 ? PLAIN_LABEL : LABEL_STYLES[at % LABEL_STYLES.length];
}
