// Reading a downloaded copy back in, from the browser: open the zip, put its
// photos and voice notes back, then send data.json to /api/import in pieces.
// Browser only. The server adds what is missing and leaves the rest alone
// (lib/importData.ts), so a run that stops part-way can simply be run again.
import { unzip, type ZipFile } from './zip';
import { EXPORT_FORMAT, EXPORT_VERSION } from './shared';

export class NotACopy extends Error {}

export type OpenedCopy = {
  // data.json, as /api/export gave it.
  data: any;
  // media key → the file in the zip.
  files: Map<string, ZipFile>;
  // Keys data.json refers to that the zip does not hold.
  absent: string[];
};

export async function openCopy(file: Blob): Promise<OpenedCopy> {
  let all: ZipFile[];
  try {
    all = await unzip(file);
  } catch {
    throw new NotACopy('That is not a copy made by Download a copy.');
  }
  // A copy that was unpacked and zipped again sits one folder down.
  const sheets = all
    .filter((f) => !f.name.startsWith('__MACOSX/') && (f.name === 'data.json' || f.name.endsWith('/data.json')))
    .sort((a, b) => a.name.length - b.name.length);
  if (sheets.length === 0) throw new NotACopy('That is not a copy made by Download a copy.');
  const root = sheets[0].name.slice(0, -'data.json'.length);

  let data: any;
  try {
    data = JSON.parse(await (await sheets[0].blob()).text());
  } catch {
    throw new NotACopy('The copy could not be read: its data file is damaged.');
  }
  if (data?.format !== EXPORT_FORMAT || !Number.isInteger(data?.version)) {
    throw new NotACopy('That is not a copy made by Download a copy.');
  }
  if (data.version > EXPORT_VERSION) {
    throw new NotACopy('That copy was made by a newer version of the app than this one.');
  }

  const files = new Map<string, ZipFile>();
  for (const f of all) {
    if (f.name.startsWith(`${root}media/`)) files.set(f.name.slice(root.length + 'media/'.length), f);
  }
  const wanted: string[] = Array.isArray(data.media) ? data.media.filter((k: unknown) => typeof k === 'string') : [];
  return { data, files, absent: wanted.filter((k) => !files.has(k)) };
}

// What a copy holds, for showing before anything is done.
export function describeCopy({ data, files, absent }: OpenedCopy) {
  const entries: any[] = Array.isArray(data.entries) ? data.entries : [];
  const lists: any[] = Array.isArray(data.lists) ? data.lists : [];
  const items = lists.flatMap((l) => (Array.isArray(l?.items) ? l.items : []));
  return {
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : null,
    exportedBy: data.exportedBy === 'publisher' || data.exportedBy === 'consumer' ? (data.exportedBy as 'publisher' | 'consumer') : null,
    moments: entries.filter((e) => e?.channel === 'noticing').length,
    songs: entries.filter((e) => e?.channel === 'jukebox').length,
    lists: lists.length,
    items: items.length,
    // On a list with hidden stars, what the person who made the copy had not rated.
    withheld: items.filter((i) => i?.withheld).length,
    dates: Array.isArray(data.dates) ? data.dates.length : 0,
    files: files.size,
    absent: absent.length,
  };
}

// One request's worth: well inside what the server takes (lib/importData.ts).
const ROWS = 20;
const WEIGHT = 120;
const weigh = (row: any) =>
  1 + ['mediaKeys', 'reactions', 'ratings', 'comments'].reduce((n, k) => n + (Array.isArray(row?.[k]) ? row[k].length : 0), 0);

type Piece = { rows: any[]; repeats: number };

// Cut rows into pieces. Something with more said about it than one piece
// holds is sent more than once, each time with the next stretch of comments:
// the server skips what it already has, so the rest simply joins it.
export function pieces(rows: any[]): Piece[] {
  const out: Piece[] = [];
  let current: Piece = { rows: [], repeats: 0 };
  let weight = 0;
  const close = () => {
    if (current.rows.length > 0) out.push(current);
    current = { rows: [], repeats: 0 };
    weight = 0;
  };
  for (const row of rows) {
    const w = weigh(row);
    if (w > WEIGHT && Array.isArray(row?.comments)) {
      close();
      const room = Math.max(1, WEIGHT - (w - row.comments.length));
      for (let i = 0; i < row.comments.length || i === 0; i += room) {
        out.push({ rows: [{ ...row, comments: row.comments.slice(i, i + room) }], repeats: i === 0 ? 0 : 1 });
      }
      continue;
    }
    if (current.rows.length === ROWS || weight + w > WEIGHT) close();
    current.rows.push(row);
    weight += w;
  }
  close();
  return out;
}

export type Restored = {
  added: Record<string, number>;
  existing: number;
  skipped: number;
  media: { added: number; kept: number; absent: number };
  // What each extension answered, by its name.
  extensions: Record<string, unknown>;
};

export class RestoreStopped extends Error {}

async function send(path: string, init: RequestInit): Promise<any> {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new RestoreStopped('The connection dropped.');
  }
  if (res.status === 401) throw new RestoreStopped('You have been signed out.');
  if (!res.ok) throw new RestoreStopped((await res.json().catch(() => null))?.error ?? 'The app refused part of the copy.');
  return res.json();
}
const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export async function restore(
  copy: OpenedCopy,
  onProgress: (step: 'media' | 'data', done: number, total: number) => void
): Promise<Restored> {
  const result: Restored = {
    added: {},
    existing: 0,
    skipped: 0,
    media: { added: 0, kept: 0, absent: copy.absent.length },
    extensions: {},
  };

  // Photos and voice notes first, so nothing is added pointing at a file
  // that is not there yet. Only the ones the app does not have are sent.
  const keys = [...copy.files.keys()];
  let seen = 0;
  onProgress('media', 0, keys.length);
  for (let i = 0; i < keys.length; i += 25) {
    const batch = keys.slice(i, i + 25);
    const { missing } = await send('/api/import/media', json({ keys: batch }));
    const wanted: string[] = Array.isArray(missing) ? missing : [];
    result.media.kept += batch.length - wanted.length;
    seen += batch.length - wanted.length;
    onProgress('media', seen, keys.length);
    // Three at a time, as the download fetches them.
    const queue = [...wanted];
    await Promise.all(
      [0, 1, 2].map(async () => {
        for (let key = queue.shift(); key; key = queue.shift()) {
          const body = await copy.files.get(key)!.blob();
          const answer = await send(`/api/import/media?key=${encodeURIComponent(key)}`, { method: 'PUT', body });
          if (answer?.kept) result.media.kept++;
          else result.media.added++;
          onProgress('media', ++seen, keys.length);
        }
      })
    );
  }

  // Then the words. Lists go before what is on them.
  const lists: any[] = Array.isArray(copy.data.lists) ? copy.data.lists : [];
  const work: { kind: string; piece: Piece }[] = [
    ...pieces(Array.isArray(copy.data.entries) ? copy.data.entries : []).map((piece) => ({ kind: 'entries', piece })),
    ...pieces(lists.map(({ items: _items, ...list }) => list)).map((piece) => ({ kind: 'lists', piece })),
    ...pieces(
      lists.flatMap((l) => (Array.isArray(l?.items) ? l.items.map((i: any) => ({ ...i, listId: l.id })) : []))
    ).map((piece) => ({ kind: 'items', piece })),
    ...pieces(Array.isArray(copy.data.dates) ? copy.data.dates : []).map((piece) => ({ kind: 'dates', piece })),
  ];
  const extensions = Object.entries(copy.data.extensions && typeof copy.data.extensions === 'object' ? copy.data.extensions : {});
  const total = work.length + extensions.length;
  let done = 0;
  onProgress('data', 0, total);
  for (const { kind, piece } of work) {
    const answer = await send('/api/import', json({ kind, rows: piece.rows }));
    for (const [what, n] of Object.entries(answer?.added ?? {})) {
      result.added[what] = (result.added[what] ?? 0) + Number(n);
    }
    // A row sent again for the rest of its comments is not "already here".
    result.existing += Number(answer?.existing ?? 0) - piece.repeats;
    result.skipped += Number(answer?.skipped ?? 0);
    onProgress('data', ++done, total);
  }
  for (const [id, data] of extensions) {
    result.extensions[id] = await send('/api/import', json({ kind: 'extension', id, data }));
    onProgress('data', ++done, total);
  }
  return result;
}
