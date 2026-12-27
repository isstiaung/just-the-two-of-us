import { NextRequest, NextResponse } from 'next/server';
import { getRoleFromRequest } from '@/lib/auth';
import { IMPORT_KINDS, MAX_IMPORT_ROWS, MAX_IMPORT_WEIGHT, importRows, importWeight, type ImportKind } from '@/lib/importData';
import { serverExtensions } from '@/lib/extensions/server';

export const dynamic = 'force-dynamic';

// One piece of a downloaded copy, read back in:
//   POST /api/import { kind: entries | lists | items | dates, rows: [...] }
//     → { added: { … }, existing, skipped }
//   POST /api/import { kind: 'extension', id, data }
//     → whatever that extension answers (or { skipped: true } when it is not
//       built in, or does not read copies back)
// Rows are as /api/export gives them; an item also carries its listId. Only
// what is missing is added, by id; nothing here is ever changed or removed
// (lib/importData.ts). The Download page's sibling, /import, sends a copy
// through here in pieces: lists before their items.
export async function POST(request: NextRequest) {
  const viewer = await getRoleFromRequest(request);
  if (!viewer) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => null);

  if (body?.kind === 'extension') {
    const extension = typeof body.id === 'string' ? serverExtensions.get(body.id) : undefined;
    if (!extension?.importData) return NextResponse.json({ skipped: true });
    return NextResponse.json((await extension.importData(body.data, { role: viewer })) ?? {});
  }

  const kind = IMPORT_KINDS.find((k) => k === body?.kind) as ImportKind | undefined;
  if (!kind || !Array.isArray(body.rows)) {
    return NextResponse.json({ error: 'kind and rows are required' }, { status: 400 });
  }
  const weight = body.rows.reduce((n: number, row: unknown) => n + importWeight(row), 0);
  if (body.rows.length > MAX_IMPORT_ROWS || weight > MAX_IMPORT_WEIGHT) {
    return NextResponse.json({ error: 'Too much in one piece' }, { status: 413 });
  }
  return NextResponse.json(await importRows(kind, body.rows));
}
