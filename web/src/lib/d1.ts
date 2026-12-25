import { env } from 'cloudflare:workers';

// The database, through the Worker's own binding (DB in cloudflare.config.ts).
// No API token and no trip over the public internet: the query runs next to
// the code.
export async function queryD1<T = Record<string, unknown>>(
  sql: string,
  params?: unknown[]
): Promise<T[]> {
  // D1 refuses `undefined` as a bound value. Treat it as NULL.
  const values = (params ?? []).map((p) => (p === undefined ? null : p));
  const { results } = await env.DB.prepare(sql).bind(...values).all<T>();
  return results ?? [];
}
