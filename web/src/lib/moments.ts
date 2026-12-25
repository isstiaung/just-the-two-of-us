import type { Entry } from './schema';

// Before the caption fix went live (deploy 13, 30 Sep 2026 15:19 IST), a photo or
// voice moment with no caption stored a filename, "3 photos", or "media" in
// `content`. From then on `content` is only ever the typed caption (or ''), so
// the placeholder test applies to those early rows alone — a real caption like
// "So...cute" must never be hidden.
export const CAPTIONS_STORED_FROM = '2026-09-30T09:50:00.000Z';
const PLACEHOLDER = /^(\d+ photos|media|[^\s]+\.[A-Za-z0-9]{2,5})$/;

// What to print as the words of a moment: the caption typed into the form
// (stored in `content`), falling back to the legacy `note` field.
export function momentCaption(
  entry: Pick<Entry, 'contentType' | 'content' | 'note' | 'createdAt'>
): {
  caption: string | null;
  note: string | null;
} {
  if (entry.contentType === 'text') {
    return { caption: entry.content, note: entry.note };
  }
  const legacy = entry.createdAt < CAPTIONS_STORED_FROM;
  const placeholder = legacy && PLACEHOLDER.test(entry.content?.trim() ?? '');
  const caption = entry.content && entry.content.trim() && !placeholder ? entry.content : null;
  // Older rows may carry the caption in `note` instead; show it once, not twice.
  const note = entry.note && entry.note !== caption ? entry.note : null;
  return { caption, note };
}
