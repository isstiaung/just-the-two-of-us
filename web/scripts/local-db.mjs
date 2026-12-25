// Sets up the LOCAL database that `npm run dev` / `npm run preview` use, by
// running every file in ../migrations that has not been run yet, and then the
// migrations of any extension in web/extensions/<id>/migrations.
//
//   npm run dev            (in one terminal)
//   npm run db:local       (in another, once, and again after adding a migration)
//
// It talks to the local dev server only (its /cdn-cgi/local/ explorer), never
// to Cloudflare. For the real database see DEPLOY.md.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const base = (process.argv[2] ?? 'http://localhost:3001').replace(/\/$/, '');
const api = `${base}/cdn-cgi/local/explorer/api/d1/database`;
const dir = path.resolve(import.meta.dirname, '../../migrations');

async function call(url, body) {
  let res;
  try {
    res = await fetch(url, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  } catch {
    throw new Error(`No local server at ${base}. Start it first with "npm run dev".`);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) throw new Error(`${url} answered ${res.status}: ${JSON.stringify(data?.errors ?? data)}`);
  return data.result;
}

const databases = await call(api);
const db = databases.find((d) => d.name === 'DB');
if (!db) throw new Error('The local server has no database bound as DB.');
const run = (sql) => call(`${api}/${encodeURIComponent(db.uuid)}/raw`, { sql });

await run('CREATE TABLE IF NOT EXISTS local_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
const [{ results }] = await run('SELECT name FROM local_migrations');
const done = new Set(results.rows.map(([name]) => name));

const extensions = path.resolve(import.meta.dirname, '../extensions');
const extensionDirs = existsSync(extensions)
  ? readdirSync(extensions, { withFileTypes: true })
      .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
      .map((e) => path.join(extensions, e.name, 'migrations'))
      .filter((d) => existsSync(d))
      .sort()
  : [];

let applied = 0;
for (const from of [dir, ...extensionDirs]) {
  for (const file of readdirSync(from).filter((f) => f.endsWith('.sql')).sort()) {
    if (done.has(file)) continue;
    await run(readFileSync(path.join(from, file), 'utf8'));
    await run(`INSERT INTO local_migrations (name, applied_at) VALUES ('${file.replace(/'/g, "''")}', '${new Date().toISOString()}')`);
    console.log(`applied ${file}`);
    applied++;
  }
}
console.log(applied ? `Local database ready (${applied} new).` : 'Local database already up to date.');
