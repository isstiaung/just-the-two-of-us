// The one place that says what an R2 key written by this app looks like:
//   noticing/<kind>-<uuid>.<ext>
// kind: photo | voice | file (file- is a legacy fallback from early uploads)
// The extension is matched case-insensitively — early uploads kept the
// camera roll's ".JPG" / ".M4A" as they were.

export type MediaKind = 'photo' | 'voice' | 'file';

const KEY = /^noticing\/(photo|voice|file)-[A-Za-z0-9-]+\.[A-Za-z0-9]+$/;

export function parseMediaKey(key: unknown): { kind: MediaKind } | null {
  if (typeof key !== 'string') return null;
  const m = key.match(KEY);
  if (!m) return null;
  return { kind: m[1] as MediaKind };
}

export function isAppMediaKey(key: unknown, want: { kind?: MediaKind | MediaKind[] } = {}): key is string {
  const parsed = parseMediaKey(key);
  if (!parsed) return false;
  if (want.kind) {
    const kinds = Array.isArray(want.kind) ? want.kind : [want.kind];
    if (!kinds.includes(parsed.kind)) return false;
  }
  return true;
}
