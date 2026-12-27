# Extensions

An extension adds something to **your** copy of the app without changing the
app itself, and without being part of this repository. It is a folder you keep
wherever you like (your own private repository, say) and place in
`web/extensions/` before you build. That folder is gitignored here.

With nothing in `web/extensions/`, the app is exactly the app. Whatever is
there when you build is built in.

Use one for the things that are yours alone: a section only the two of you
would want, or an extra panel on one of your lists.

## The shape of one

```
web/extensions/
  recipes/                  ← the folder name is the extension's id
    client.tsx              ← what it shows (optional)
    server.ts               ← what it answers (optional)
    migrations/             ← its own tables (optional)
      recipes_0001_notes.sql
    recipes.test.ts         ← its tests (optional)
```

Folders without a `client.tsx` or `server.ts` are ignored, so the same place
can hold your own scripts and notes.

### `client.tsx`

The default export says where it appears. Everything is optional.

```tsx
'use client';
import type { ClientExtension } from '@/lib/extensions/types';

const extension: ClientExtension = {
  // A section of its own: an entry in the menu and a page at /x/recipes.
  section: {
    label: 'Recipes',
    Page: ({ path, myRole }) => <p>…</p>,
  },
  // On a list's page, above the things on it.
  ListPanel: ({ list, items, myRole }) => null,
  // On each card on a list's page.
  ItemExtra: ({ list, item, myRole }) => null,
  // On Home, under the greeting.
  HomeCard: ({ myRole }) => null,
};

export default extension;
```

A panel is shown on every list. If yours only makes sense on some, return
`null` on the others.

### `server.ts`

The default export answers requests to `/api/x/<id>/…`. It is only ever called
for someone who is signed in. Return `null` for anything it does not handle.

```ts
import { NextResponse } from 'next/server';
import type { ServerExtension } from '@/lib/extensions/types';

const extension: ServerExtension = {
  async api(request, { path, role }) {
    // GET /api/x/recipes/notes
    if (request.method === 'GET' && path[0] === 'notes') {
      return NextResponse.json([]);
    }
    return null;
  },
};

export default extension;
```

#### What it keeps, in a downloaded copy

The Download page saves everything the two of you have added as one zip. An
extension with data of its own can add it by giving `exportData`:

```ts
const extension: ServerExtension = {
  async exportData({ role }) {
    return { notes: await liveNotes() };
  },
};
```

Whatever it returns (anything JSON can hold) goes into the copy's `data.json`
under `extensions.<id>`. Follow the app's own rules there: leave out what has
been removed, and give only what `role` is allowed to see. If it throws, the
download fails and says so, rather than saving a copy with a part missing.

The Import page reads a copy back in. An extension that wants its part back
gives `importData`, which is handed exactly what its `exportData` once
returned:

```ts
const extension: ServerExtension = {
  async importData(data, { role }) {
    const notes = Array.isArray((data as any)?.notes) ? (data as any).notes : [];
    return { added: await addMissingNotes(notes) };
  },
};
```

Keep to the app's rule for imports: add what is missing (match by id), leave
what is already there exactly as it is, remove nothing, so reading the same
copy in twice adds nothing the second time. Check `data` as you would
anything a browser sends: the file has been on someone's device. Without
`importData`, that part of a copy is passed over.

An extension may import anything the app has (`@/lib/db` for the database,
`@/lib/listsDb`, `@/lib/people`, and so on). The rule for the app holds for
extensions too: anything that imports `@/lib/db` is server-only, so keep it
out of `client.tsx`.

### Its own tables

Put SQL files in the extension's `migrations/` folder. Start every table name
with `ext_<id>_` and every file name with the id, so neither can collide with
the app's:

```
recipes_0001_notes.sql   →   CREATE TABLE IF NOT EXISTS ext_recipes_notes (…);
```

- `npm run db:local` applies them to your local database, after the app's.
- `npm test` builds its test database from the app's migrations and then yours.
- For the live database, apply them yourself before you deploy:

  ```bash
  npx cf d1 migrations apply <DATABASE_ID> --dir extensions/recipes/migrations
  ```

### Tests

Any `*.test.ts` under `web/extensions/` runs with `npm test`. The helpers in
`@/test/helpers` work there too. An extension's API is reached through the
app's own route:

```ts
import { GET } from '@/app/api/x/[ext]/[[...path]]/route';
import { request, params, json } from '@/test/helpers';

const res = await GET(
  await request('/api/x/recipes/notes', { as: 'publisher' }),
  params({ ext: 'recipes', path: ['notes'] })
);
```

## Building and deploying with extensions

`npm run dev`, `npm run build` and `npm test` use whatever is in
`web/extensions/` at the time.

`npm run deploy` builds a clean copy of `main` and copies `web/extensions/`
into it. Because extensions are not part of this repository:

- if `web/extensions/` is a Git repository of its own, the deploy refuses
  while it has uncommitted changes;
- the tests (the app's and the extensions') are run before anything ships,
  since no pull request ever tested the two together.

## What is private, and what is not

An extension's code never enters this repository. In your deployed copy:

- `server.ts` runs on the server only;
- every `/api/x/…` request and every `/x/…` page needs a session;
- `client.tsx` is browser code. Like the rest of the app's browser code it is
  served as a static file with an unguessable name, and nothing on the sign-in
  page points to it — but it is not behind the session. Keep anything that must
  stay secret in `server.ts` and in the database.
