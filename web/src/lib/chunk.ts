// Cloudflare D1 allows at most 100 bound parameters per statement. Every
// `WHERE id IN (...)` over a list that can grow (a long list, a page of moments)
// goes through this so the list is split into safe batches.
export const D1_MAX_PARAMS = 100;
const BATCH = 90;

export function chunk<T>(items: T[], size: number = BATCH): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

// Run `query` once per batch of ids and concatenate the rows.
export async function inBatches<Id, Row>(
  ids: Id[],
  query: (batch: Id[]) => Promise<Row[]>
): Promise<Row[]> {
  const rows: Row[] = [];
  for (const batch of chunk(ids)) rows.push(...(await query(batch)));
  return rows;
}
