// Calendar maths for shared dates. Everything works on YYYY-MM-DD strings and
// a "today" the caller supplies (the browser's local date), so no time zone
// ever shifts a birthday by a day.

export const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDay(s: unknown): s is string {
  if (typeof s !== 'string' || !ISO_DAY.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export type DateInput = { title: string; date: string; repeats: boolean; note: string | null };

export const MAX_DATE_TITLE = 120;

// What a shared date may hold, checked the same way on add and on edit. With
// `base` (the date as it is now) only what is sent changes. Returns the
// cleaned values, or a message saying what is wrong.
export function readDateInput(body: any, base?: DateInput): DateInput | string {
  const sent = (key: string) => !base || (body != null && Object.prototype.hasOwnProperty.call(body, key));

  const title = sent('title') ? (typeof body?.title === 'string' ? body.title.trim() : '') : base!.title;
  if (!title) return 'title is required';
  if (title.length > MAX_DATE_TITLE) return 'title is too long';

  const date = sent('date') ? body?.date : base!.date;
  if (!isIsoDay(date)) return 'date must be YYYY-MM-DD';

  const repeats = sent('repeats') ? (body?.repeats === undefined ? true : !!body.repeats) : base!.repeats;
  const note = sent('note')
    ? typeof body?.note === 'string' && body.note.trim()
      ? body.note.trim()
      : null
    : base!.note;
  return { title, date, repeats, note };
}

// A calendar month, 'YYYY-MM'.
export const ISO_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

// The instant a month ends where this code runs (the first moment of the
// next one), as the UTC timestamp rows are stamped with. Browser side.
export function monthEndIso(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 1).toISOString();
}

// '2026-03' → 'March 2026'
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
}

export function todayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toUtc(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((toUtc(toIso) - toUtc(fromIso)) / 86_400_000);
}

export type Upcoming = {
  // The next time this date comes round (today counts), or the date itself
  // for a one-off that has passed.
  next: string;
  // Days from today to `next`; negative for a one-off in the past.
  daysUntil: number;
  // For a repeating date: how many years it will have been on `next`
  // (0 for the very first time).
  years: number | null;
  past: boolean;
};

export function upcoming(date: string, repeats: boolean, today: string): Upcoming {
  if (!repeats) {
    const daysUntil = daysBetween(today, date);
    return { next: date, daysUntil, years: null, past: daysUntil < 0 };
  }
  // A yearly date that hasn't happened even once yet (a wedding next year)
  // counts down to the day itself — not to a "this year" copy before it began.
  if (date >= today) {
    return { next: date, daysUntil: daysBetween(today, date), years: 0, past: false };
  }
  const [y, m, d] = date.split('-').map(Number);
  const [ty] = today.split('-').map(Number);
  // 29 Feb on a non-leap year lands on 28 Feb.
  const onYear = (year: number) => {
    const dt = new Date(Date.UTC(year, m - 1, d));
    if (dt.getUTCMonth() !== m - 1) return `${year}-${String(m).padStart(2, '0')}-28`;
    return `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  };
  let next = onYear(ty);
  if (daysBetween(today, next) < 0) next = onYear(ty + 1);
  const nextYear = Number(next.slice(0, 4));
  return { next, daysUntil: daysBetween(today, next), years: nextYear - y, past: false };
}

// "today", "tomorrow", "in 12 days", "in 3 months", "42 days ago"
export function describeDays(days: number): string {
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  const abs = Math.abs(days);
  const text =
    abs >= 60 ? `${Math.round(abs / 30)} months` : abs >= 14 ? `${Math.round(abs / 7)} weeks` : `${abs} days`;
  return days > 0 ? `in ${text}` : `${text} ago`;
}

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
