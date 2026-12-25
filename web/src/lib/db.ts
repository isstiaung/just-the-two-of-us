import { drizzle } from 'drizzle-orm/sqlite-proxy';
import { queryD1 } from './d1';
import * as schema from './schema';

export const db = drizzle(
  async (sql, params, method) => {
    const rows = await queryD1(sql, params as unknown[]);

    if (method === 'run') {
      return { rows: [] };
    }

    return { rows: rows.map((row) => Object.values(row)) };
  },
  { schema }
);
