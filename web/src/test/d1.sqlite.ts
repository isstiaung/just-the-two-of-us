// Test stand-in for lib/d1.ts. vitest.config.ts aliases '@/lib/d1' here, so
// `db` (Drizzle over sqlite-proxy) and every route hit an in-memory SQLite
// database built from the real migrations in ../../migrations, followed by
// the migrations of any extension in web/extensions/.
import { DatabaseSync } from 'node:sqlite';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

let database: DatabaseSync | null = null;

const MIGRATIONS_DIR = path.resolve(import.meta.dirname, '../../../migrations');
const EXTENSIONS_DIR = path.resolve(import.meta.dirname, '../../extensions');

// <extensions>/<id>/migrations, for every extension that has one.
function extensionMigrationDirs(): string[] {
  if (!existsSync(EXTENSIONS_DIR)) return [];
  return readdirSync(EXTENSIONS_DIR, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
    .map((e) => path.join(EXTENSIONS_DIR, e.name, 'migrations'))
    .filter((dir) => existsSync(dir))
    .sort();
}

export function resetTestDatabase() {
  database?.close();
  database = new DatabaseSync(':memory:');
  for (const dir of [MIGRATIONS_DIR, ...extensionMigrationDirs()]) {
    const files = readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    for (const file of files) {
      database.exec(readFileSync(path.join(dir, file), 'utf8'));
    }
  }
}

function getDatabase(): DatabaseSync {
  if (!database) resetTestDatabase();
  return database!;
}

export async function queryD1<T = Record<string, unknown>>(
  sql: string,
  params?: unknown[]
): Promise<T[]> {
  const stmt = getDatabase().prepare(sql);
  const args = (params ?? []) as never[];
  // D1 returns rows for anything that produces them (SELECT, RETURNING) and an
  // empty result set for plain writes. Statements that return no columns must
  // go through run(), or SQLite complains.
  const returnsRows = /^\s*(select|with|pragma)/i.test(sql) || /\breturning\b/i.test(sql);
  if (!returnsRows) {
    stmt.run(...args);
    return [];
  }
  return stmt.all(...args) as T[];
}
