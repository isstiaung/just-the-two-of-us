// The only way this app is deployed:  npm run deploy
//
// It deploys exactly what is on the main branch of the Git remote, built from a
// clean copy, so what is live is always merged work and never a local edit.
//
//   npm run deploy                  build and deploy
//   npm run deploy -- --build-only  build and validate; deploy nothing
//   npm run deploy -- --no-promote  upload a version without sending traffic to it
//   npm run deploy -- --secrets-file /path/to/file
//                                   the FIRST deploy only: a Worker that does not
//                                   exist yet must be given its secrets with its
//                                   first version (see DEPLOY.md)
//
// Extensions in web/extensions/ (see EXTENSIONS.md) are not part of this
// repository, so they are copied into the clean copy as they are on disk. If
// that folder is a Git repository of its own it must have nothing uncommitted,
// and the tests (the app's and the extensions') are run before anything ships.
//
// Settings come from the environment or a gitignored web/.env (see
// .env.example). Signing in to Cloudflare is `npx cf auth login`, once.
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const web = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const buildOnly = args.includes('--build-only');
const at = args.indexOf('--secrets-file');
const secretsFile = at === -1 ? null : path.resolve(args[at + 1] ?? '');
const passThrough = args.filter((a, i) => a !== '--build-only' && i !== at && (at === -1 || i !== at + 1));

const fail = (message) => {
  console.error(`\nNot deployed: ${message}\n`);
  process.exit(1);
};
const git = (...a) => execFileSync('git', a, { cwd: web, encoding: 'utf8' }).trim();
const run = (cmd, a, opts) => {
  const res = spawnSync(cmd, a, { stdio: 'inherit', ...opts });
  if (res.status !== 0) throw new Error(`${cmd} ${a.join(' ')} failed`);
};

if (secretsFile && !existsSync(secretsFile)) fail(`there is no secrets file at ${secretsFile}.`);

// --- settings: web/.env, overridden by the real environment
const settings = {};
const envFile = path.join(web, '.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !line.trim().startsWith('#')) settings[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}
const env = { ...settings, ...process.env };
// The two display names are written into the browser code at build time.
for (const name of ['NEXT_PUBLIC_PUBLISHER_NAME', 'NEXT_PUBLIC_CONSUMER_NAME']) {
  if (!env[name]?.trim()) fail(`${name} is not set. Put it in web/.env (see .env.example).`);
}

// --- only main, only as it is on the remote
if (git('status', '--porcelain')) fail('there are uncommitted changes.');
const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
if (branch !== 'main') fail(`this is the "${branch}" branch. Deploys come from main.`);
let remote;
try {
  remote = git('rev-parse', '--abbrev-ref', 'main@{upstream}').split('/')[0];
} catch {
  fail('main does not track a remote branch.');
}
git('fetch', '--quiet', remote, 'main');
const head = git('rev-parse', 'HEAD');
if (head !== git('rev-parse', 'FETCH_HEAD')) fail(`local main is not what ${remote}/main holds. Pull or push first.`);
const short = head.slice(0, 7);
const subject = git('log', '-1', '--format=%s');

// --- extensions: whatever is in web/extensions/, as long as it is committed
const extensionsDir = path.join(web, 'extensions');
const extensions = existsSync(extensionsDir)
  ? readdirSync(extensionsDir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules')
      .map((e) => e.name)
  : [];
if (extensions.length > 0 && existsSync(path.join(extensionsDir, '.git'))) {
  const dirty = execFileSync('git', ['status', '--porcelain'], { cwd: extensionsDir, encoding: 'utf8' }).trim();
  if (dirty) fail('there are uncommitted changes in web/extensions.');
}

// --- build in a clean copy of that commit
const tree = mkdtempSync(path.join(tmpdir(), 'deploy-'));
let ok = false;
try {
  git('worktree', 'add', '--detach', '--quiet', tree, head);
  const dir = path.join(tree, path.relative(git('rev-parse', '--show-toplevel'), web));
  console.log(`\nBuilding ${short} "${subject}" in a clean copy…\n`);
  run('npm', ['ci', '--no-audit', '--no-fund'], { cwd: dir });
  if (extensions.length > 0) {
    console.log(`\nWith ${extensions.length === 1 ? 'the extension' : 'extensions'}: ${extensions.join(', ')}\n`);
    for (const name of extensions) {
      cpSync(path.join(extensionsDir, name), path.join(dir, 'extensions', name), { recursive: true });
    }
    // Pull requests test the app without extensions. This is the only place
    // the two are tested together.
    run('npx', ['vitest', 'run'], { cwd: dir, env });
  }
  run('npx', ['vite', 'build'], { cwd: dir, env });

  // The names must really be in what was built.
  const built = path.join(dir, '.cloudflare/output');
  const text = (d) =>
    readdirSync(d, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? text(path.join(d, e.name)) : e.name.endsWith('.js') ? [readFileSync(path.join(d, e.name), 'utf8')] : []
    );
  const all = text(built).join('\n');
  // The two display names always; the app's own name and line only when set.
  for (const name of ['NEXT_PUBLIC_PUBLISHER_NAME', 'NEXT_PUBLIC_CONSUMER_NAME', 'NEXT_PUBLIC_APP_NAME', 'NEXT_PUBLIC_APP_TAGLINE']) {
    if (name.startsWith('NEXT_PUBLIC_APP_') && !env[name]?.trim()) continue;
    const value = env[name].trim();
    // However the bundler chose to quote it.
    if (!['"', "'", '`'].some((q) => all.includes(q + value + q))) throw new Error(`the build does not contain ${name}`);
  }

  // Normally vinext's deploy command, which runs `cf deploy --prebuilt`. It has
  // no way to pass a secrets file, so the first deploy calls cf itself.
  const deploy = secretsFile
    ? ['cf', 'deploy', '--prebuilt', '--tag', short, '--message', subject, '--secrets-file', secretsFile, ...passThrough]
    : ['vinext-cloudflare', 'deploy', '--skip-build', '--tag', short, '--message', subject, ...passThrough];
  if (buildOnly) deploy.push('--dry-run');
  run('npx', deploy, { cwd: dir, env });
  ok = true;
} catch (error) {
  console.error(`\n${error.message}`);
} finally {
  try {
    git('worktree', 'remove', '--force', tree);
  } catch {
    rmSync(tree, { recursive: true, force: true });
    try { git('worktree', 'prune'); } catch {}
  }
}

if (!ok) fail('see the error above. Nothing was changed on Cloudflare unless the deploy step itself had started.');
console.log(buildOnly ? `\n${short} builds and validates. Nothing was deployed.\n` : `\nDeployed ${short}. Now check the live app.\n`);
