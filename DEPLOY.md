# Running and Deploying

The whole product is one web app in `web/`. It runs on **Cloudflare Workers**,
with its data in **Cloudflare D1** (database) and **Cloudflare R2** (photos and
voice notes). One Cloudflare account is all it needs.

It is a Next.js app (App Router) built with [vinext](https://github.com/cloudflare/vinext),
Cloudflare's way of running Next.js on Workers. The Cloudflare CLI is `cf`,
installed with the project (`npx cf …`).

---

## Run it on your own machine

No Cloudflare account is needed. The database and the bucket are simulated
locally, in `web/.cloudflare/state`.

```bash
cd web
npm install
cp .env.example .env            # the two display names (and, if you like, your copy's own name)
cp .dev.vars.example .dev.vars  # two passwords and a signing secret, for local use
npm run dev                     # http://localhost:3001
```

In a second terminal, once (and again whenever a migration is added):

```bash
npm run db:local                # creates the tables in the local database
```

Other commands:

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests (an in-memory database built from `migrations/`) |
| `npm run typecheck` | TypeScript |
| `npm run build` then `npm run preview` | The production build, run locally in Cloudflare's runtime |

To start again with an empty local database, stop the server and delete
`web/.cloudflare/state`.

---

## Deploy your own copy

### 1. Sign in

```bash
cd web
npx cf auth login
```

### 2. Create the database and the bucket (once)

```bash
npx cf d1 create --name for-you-db
npx cf r2 buckets create --name for-you-media
```

`cf d1 create` prints the database's ID. Use it to create the tables:

```bash
npx cf d1 migrations apply <DATABASE_ID> --dir ../migrations
```

If you chose other names, set `D1_DATABASE_NAME` / `R2_BUCKET_NAME` in
`web/.env`. The app finds both by name; no ID is stored in this repository.

### 3. Settings

`web/.env` (gitignored) holds the two display names and, optionally, what
your copy calls itself (`NEXT_PUBLIC_APP_NAME`; unset, it is "Just the Two of
Us") and the line under that name on the sign-in page
(`NEXT_PUBLIC_APP_TAGLINE`; unset, "A shared space for two") — see
`.env.example`.

The three secrets live on Cloudflare, never in a file in this repository:

| Secret | What it is |
| --- | --- |
| `PUBLISHER_PASSWORD` | The first person's password |
| `CONSUMER_PASSWORD` | The second person's password |
| `JWT_SECRET` | Signs the sign-in cookie. Any long random text: `openssl rand -base64 48` |

Both passwords give the same full access. They only tell the app who is
signed in.

A Worker that does not exist yet has to be given its secrets together with its
first version, so the first deploy is different from every later one.

### 4. Deploy

**The first time.** Write the three secrets to a file *outside* this
repository, one `NAME=value` per line, deploy with it, then delete it:

```bash
npm run deploy -- --secrets-file /somewhere/else/secrets.env
rm /somewhere/else/secrets.env
```

**Every time after that:**

```bash
npm run deploy
```

To change a secret later (the Worker is called `for-you` unless you set
`WORKER_NAME`):

```bash
npx cf workers secrets update JWT_SECRET --worker for-you --type secret_text --text '…'
```

`npm run deploy` is the only way the app is deployed. The script
(`web/scripts/deploy.mjs`):

1. refuses unless you are on `main`, with nothing uncommitted, and local `main`
   is exactly what the Git remote holds — so what is live is always merged work;
2. builds that commit in a clean temporary copy, together with any
   extensions in `web/extensions/` (see [`EXTENSIONS.md`](EXTENSIONS.md)),
   running the tests first when there are extensions;
3. checks the display names made it into the build;
4. deploys, tagging the Cloudflare version with the commit.

`npm run deploy -- --build-only` does everything except deploy.

Nothing deploys on its own: not a push, not a merged pull request. Do not
connect Cloudflare's Git builds to a public copy of this repository.

### 5. Your own address

Without one, the app is served at the Worker's `workers.dev` address. To use
your own (the domain must be on the same Cloudflare account), list it in
`web/.env` and deploy:

```
APP_DOMAINS=example.com,www.example.com
```

Cloudflare creates the DNS records and certificates itself, so the names must
not already have DNS records: delete those first. With a custom domain set, the
`workers.dev` address is switched off. `www.<address>` redirects to
`<address>` when both are listed.

### 6. Check it

Open the address, sign in as each person, add a moment with a photo, play a
voice note, make a list and rate something on it.

---

## Database changes

Schema lives in `migrations/*.sql`, numbered, applied in order:
`0001_initial.sql` is the whole schema as it stands. To change it, add the
next numbered file (keep it additive: new tables, new columns), then:

```bash
npm run db:local                                               # your machine
npx cf d1 migrations apply <DATABASE_ID> --dir ../migrations   # the live database
```

Apply a migration to the live database **before** deploying code that needs
it. A deploy can be rolled back; a migration cannot, which is why they only
ever add.

`npx cf d1 list` shows the database's ID. An ad-hoc query:

```bash
npx cf d1 query <DATABASE_ID> --sql "SELECT COUNT(*) FROM entries"
```

`npm run db:generate` (Drizzle Kit) drafts SQL from changes to
`web/src/lib/schema.ts`; move what it writes into the next numbered file in
`migrations/`.
