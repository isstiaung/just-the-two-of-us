# Just the Two of Us — A Shared Space for Two

A single, responsive Next.js web app shared by two people (a couple).
Either of them can add **moments** ("I noticed this and thought of you" — photos,
notes, voice), **songs**, and things to **lists** they are deciding on together
(places to eat, films, trips…) — and everything they add is visible to both of
them immediately. A list can have stars: each person rates 1–5, and on a blind
list neither sees the other's stars until they have rated it themselves.

> History: this started as an asymmetric "drip delivery" gift (a publisher who
> queued surprises + a consumer who received them on a schedule) with a separate
> Expo Android publisher app. That model was removed. There is now **no queue, no
> delivery scheduling, and no asymmetry** — it's one shared, symmetric experience
> on the web, responsive for desktop and mobile.

## Overview

One Next.js web app, password-protected. Two passwords exist only to identify
*who* is logged in (used to attribute what each person adds and rates) — both
grant the same full access. Both people can add and see everything, on any device.

Two channels in the `entries` table (kept as DB `channel` values for
compatibility; labelled in the UI), plus **Lists** and shared **Dates** in
their own tables:
1. **Moments** (`channel = 'noticing'`) — Photos, short text, or voice notes.
2. **Songs** (`channel = 'jukebox'`) — One link per song (Spotify/YouTube/Apple Music).
3. **Lists** (`lists`, `list_items`, `item_ratings`) — Any number of lists the
   two make themselves, each with optional labels, extra fields and 1–5 stars.

Everything is visible the moment it's added. No background jobs, no schedules.

## Tech Stack

- **Framework:** Next.js 16 (App Router), React 19
- **Hosting:** Cloudflare Workers, built with vinext (Cloudflare's Next.js-on-
  Workers toolchain: Vite + `@cloudflare/vite-plugin`). Config in
  `web/cloudflare.config.ts`; the CLI is `cf` (`npx cf …`), not Wrangler.
- **Database:** Cloudflare D1, through the Worker's `DB` binding, wrapped with
  Drizzle ORM over the sqlite-proxy driver
- **Media Storage:** Cloudflare R2, through the Worker's `MEDIA` binding. No
  access keys, no signed links.
- **Auth:** Simple password-based. Two passwords, signed-JWT cookie sessions.
  No OAuth, no user accounts.
- **UI:** Tailwind CSS, warm cream/serif theme, responsive (mobile-first, scales
  up to desktop).

There is no mobile app. Both people use the responsive web app in a browser.

## Architecture

```
┌──────────────────┐      ┌──────────────────────────────┐
│  Any browser      │      │  Next.js on Cloudflare Workers│
│  (desktop/mobile, │─────▶│                                │
│   both people)    │      │  /api/*  → API routes          │
└──────────────────┘      │  /, /feed, /songs, /lists → UI │
                           │                                │
                           │  Talks to:                     │
                           │  ├── Cloudflare D1 (binding)   │
                           │  └── Cloudflare R2 (binding)  │
                           └──────────────────────────────┘
```

## Project Structure

```
just-the-two-of-us/
├── web/                                   # The Next.js app (the whole product)
│   ├── src/
│   │   ├── app/
│   │   │   ├── layout.tsx                  # Root layout (fonts, PWA/Apple web-app metadata)
│   │   │   ├── manifest.ts                 # Web manifest (Add to Home Screen)
│   │   │   ├── page.tsx                    # Login (→ /home)
│   │   │   ├── home/page.tsx               # Home: greeting, what awaits your stars, next date, on this day, latest 3 each
│   │   │   ├── globals.css
│   │   │   ├── feed/page.tsx               # Moments: list + add + delete
│   │   │   ├── songs/page.tsx              # Songs: list + add + delete
│   │   │   ├── lists/page.tsx              # Lists: every list + make one (with starting points)
│   │   │   ├── lists/[id]/page.tsx         # One list: stats, search, filters, add, 1–5★, settings
│   │   │   ├── x/[ext]/[[...path]]/page.tsx # A section an extension adds
│   │   │   ├── dates/page.tsx              # Dates: shared anniversaries, soonest first
│   │   │   ├── trash/page.tsx              # Trash: removed entries, lists, list items, dates; Restore
│   │   │   ├── search/page.tsx             # Search: moments, songs, list items and dates by their words
│   │   │   ├── year/page.tsx               # A year looked back on: counts and a few things picked out
│   │   │   ├── download/page.tsx           # Download a copy: one zip, put together in the browser
│   │   │   ├── import/page.tsx             # Put a copy back: adds what is missing, a piece at a time
│   │   │   └── api/
│   │   │       ├── auth/route.ts           # POST login (sets cookie)
│   │   │       ├── logout/route.ts         # POST clears cookie
│   │   │       ├── me/route.ts             # GET current viewer's identity, lists pinned to the menu, what is new
│   │   │       ├── seen/route.ts           # POST "I am looking at this section now"
│   │   │       ├── search/route.ts         # GET ?q= what matches, across everything
│   │   │       ├── year/route.ts           # GET ?year= that year looked back on
│   │   │       ├── home/route.ts           # GET everything the Home page shows, one round trip
│   │   │       ├── entries/route.ts        # POST create, GET list
│   │   │       ├── entries/[id]/route.ts   # PATCH the words; DELETE = soft delete (sets deleted_at)
│   │   │       ├── entries/[id]/restore/route.ts # POST clears deleted_at
│   │   │       ├── entries/[id]/reaction/route.ts # POST set/switch/clear reaction
│   │   │       ├── entries/[id]/comments/route.ts # GET (locked on unrated blind-list items), POST add
│   │   │       ├── comments/[id]/route.ts  # DELETE own comment (soft)
│   │   │       ├── trash/route.ts          # GET removed entries
│   │   │       ├── export/route.ts         # GET everything the viewer can see, as one object
│   │   │       ├── import/route.ts         # POST one piece of a downloaded copy; adds what is missing
│   │   │       ├── import/media/route.ts   # POST which files are missing; PUT one back under its own key
│   │   │       ├── entries/stats/route.ts  # GET totals per channel
│   │   │       ├── feed/route.ts           # GET all entries (paginated)
│   │   │       ├── feed/[channel]/route.ts # GET by channel (moments or songs)
│   │   │       ├── feed/[channel]/months/route.ts # GET the months that have something, with counts
│   │   │       ├── lists/route.ts          # GET all lists (+ counts), POST make one
│   │   │       ├── lists/[id]/route.ts     # GET list + items, PATCH settings, DELETE (soft)
│   │   │       ├── lists/[id]/restore/route.ts
│   │   │       ├── lists/[id]/items/route.ts # POST add to a list
│   │   │       ├── items/route.ts          # GET ?deleted=1 (the Trash)
│   │   │       ├── items/[id]/route.ts     # PATCH what it says, DELETE (soft); …/restore/route.ts POST
│   │   │       ├── items/[id]/rating/route.ts # POST upsert this person's 1–5 stars
│   │   │       ├── items/[id]/done/route.ts # POST tick something off, or untick it
│   │   │       ├── x/[ext]/[[...path]]/route.ts # Handed to an extension's server.ts
│   │   │       ├── upload/route.ts         # POST media → R2
│   │   │       └── media/[key]/route.ts    # GET the file itself, from R2 (Range + ETag)
│   │   ├── lib/
│   │   │   ├── d1.ts                        # queryD1(): the D1 binding        
│   │   │   ├── db.ts                        # Drizzle sqlite-proxy over D1
│   │   │   ├── schema.ts                    # Drizzle schema (entries, entry_media, lists, list_items, item_ratings, …)
│   │   │   ├── media.ts                     # attachMedia(): photo list per moment; MAX_PHOTOS
│   │   │   ├── reactions.ts                 # emoji set + attachReactions()
│   │   │   ├── comments.ts                  # commentsFor(), blind-rule lock, counts
│   │   │   ├── useMe.ts                     # client hooks: who is viewing; lists pinned to the menu; what is new
│   │   │   ├── useSeen.ts                   # useIsNew(): mark a section looked at; "is this new to me?"
│   │   │   ├── news.ts                      # newsFor(), markSeen(): new since you last looked (server only)
│   │   │   ├── lists.ts                     # Shared list types + bothLove(), matchesSearch(), matchesWords(), sameTitle(), PRESETS, LIMITS (no db)
│   │   │   ├── listsDb.ts                   # listView(), itemView(), liveList(), liveItem(), readListInput(), readItemInput()
│   │   │   ├── ratings.ts                   # attachRatings(): stars + blind rule (shared by lists + home)
│   │   │   ├── extensions/                  # types.ts, client.ts, server.ts: what is in web/extensions/ at build time
│   │   │   ├── songEmbed.ts                 # pasted link -> embeddable player URL (or null)
│   │   │   ├── dates.ts                     # calendar maths: upcoming(), describeDays(), isIsoDay(), monthEndIso()
│   │   │   ├── localTime.ts                 # localShift(), yearBounds(), localIso(): the viewer's own calendar on the server
│   │   │   ├── yearReview.ts                # yearReview(): what the year page shows (server only)
│   │   │   ├── compressImage.ts             # browser-side photo compression
│   │   │   ├── appName.ts                   # APP_NAME / APP_SHORT_NAME / APP_TAGLINE: what the app calls itself (build settings)
│   │   │   ├── moments.ts                   # momentCaption(): what words a moment shows
│   │   │   ├── mediaKeys.ts                 # isAppMediaKey(): the one rule for valid R2 keys
│   │   │   ├── shared.ts                    # Constants the browser and server share (never imports the db)
│   │   │   ├── chunk.ts                     # inBatches(): keep IN (...) under D1's 100-param cap
│   │   │   ├── exportData.ts                # buildExport(): what goes in a downloaded copy (server only)
│   │   │   ├── importData.ts                # importRows(): a piece of a copy, checked and merged by id (server only)
│   │   │   ├── restore.ts                   # openCopy(), restore(): read a copy and send it up in pieces (browser only)
│   │   │   ├── backup.ts                    # buildBackup(): export + each media file → one zip (browser only)
│   │   │   ├── zip.ts                       # zip(): a zip file written without compression; unzip(); crc32()
│   │   │   ├── uploadClip.ts                # uploadTo(): POST the file to /api/upload
│   │   │   ├── recording.ts                 # startRecording(): a voice note from the microphone (browser only)
│   │   │   ├── r2.ts                        # putMedia() / getMedia(): the R2 binding
│   │   │   ├── getJson.ts                   # getJson(): page loads that throw on failure, 401 → sign-in
│   │   │   ├── passwords.ts                 # Timing-safe password check (server only, node:crypto)
│   │   │   ├── loginLimit.ts                # Sign-in lockout counts in D1 (login_attempts)
│   │   │   └── auth.ts                      # JWT cookie + getRoleFromRequest (no Node-only imports)
│   │   ├── components/
│   │   │   ├── AppHeader.tsx                # Shared warm header/nav + sign out
│   │   │   ├── LoadFailed.tsx               # "Couldn’t load this just now" + Try again
│   │   │   ├── NewTag.tsx                   # The "New" mark on what was added since you last looked
│   │   │   ├── AddMoment.tsx                # Collapsible add form: one caption box + photos, or a voice note recorded here or picked as a file
│   │   │   ├── AddSong.tsx                  # Collapsible add form (link + note)
│   │   │   ├── AddDate.tsx                  # Collapsible add form (title, date, yearly/once, note)
│   │   │   ├── DateFields.tsx               # The date boxes, shared by AddDate and EditDate
│   │   │   ├── EditDate.tsx                 # Change a date already added
│   │   │   ├── EditWords.tsx                # Change a moment's caption, or a song's link and note, inside its card
│   │   │   ├── SaveCancel.tsx               # The foot of an edit form
│   │   │   ├── AddItem.tsx                  # Collapsible add form for a list (title, label, extra fields, note); warns on a repeat
│   │   │   ├── EditItem.tsx                 # The same boxes, filled in, to change something already on a list
│   │   │   ├── ItemFields.tsx               # The boxes themselves, shared by AddItem and EditItem
│   │   │   ├── ListForm.tsx                 # Make a list / change its settings
│   │   │   ├── ListStats.tsx                # Per-person totals: count, per label, avg
│   │   │   ├── ExtensionSlots.tsx           # Where extensions may show something (list page, cards, Home)
│   │   │   └── consumer/                    # Card components (shared by both people)
│   │   │       ├── SongCard.tsx
│   │   │       ├── NoticingCard.tsx         # A "moment" card
│   │   │       ├── PhotoGrid.tsx            # 1–6 photos: full-width or tiled + viewer
│   │   │       ├── ReactionBar.tsx          # ❤️ 😂 😢 😮 — one per person, tap to toggle
│   │   │       ├── Comments.tsx             # "💬 n" inline thread; delete own only
│   │   │       ├── ItemCard.tsx             # A list item: label, fields, 1–5★ (blind until you rate) + author
│   │   │       └── EmptyState.tsx
│   │   └── proxy.ts                         # Auth: valid cookie required; both roles full access
│   ├── extensions/                         # Gitignored. Your own extensions (see EXTENSIONS.md)
│   ├── public/icons/                       # PNG icons for the manifest + apple-touch-icon
│   ├── scripts/deploy.mjs                  # `npm run deploy`: the only way to deploy
│   ├── scripts/local-db.mjs                # `npm run db:local`: migrations → local database
│   ├── cloudflare.config.ts                # The Worker: name, bindings (DB, MEDIA), secrets
│   ├── vite.config.ts                      # vinext + Cloudflare plugins
│   ├── next.config.js
│   ├── tailwind.config.cjs                 # colour classes → CSS variables (light and dark in globals.css)
│   └── package.json
├── migrations/
│   ├── 0001_initial.sql                     # the whole schema; later changes are new numbered files, additive
│   ├── 0002_ticks.sql                       # lists.ticks, list_items.done_at / done_by
│   └── 0003_last_seen.sql                   # last_seen: when each person last looked at each section
├── .github/                                # bug-report form; PR workflow (types, tests, build)
├── README.md · CONTRIBUTING.md · SECURITY.md · LICENSE
├── EXTENSIONS.md
├── DEPLOY.md
└── CLAUDE.md
```

## D1 Database Schema

Reached through the Worker's `DB` binding.

```sql
CREATE TABLE entries (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL CHECK(channel IN ('noticing', 'jukebox')),
  content_type TEXT NOT NULL CHECK(content_type IN ('text', 'photo', 'voice', 'link')),
  content TEXT NOT NULL,
  note TEXT,
  media_key TEXT,
  created_by TEXT,                -- 'publisher' | 'consumer' — who added it; null on early rows
  created_at TEXT NOT NULL,
  deliver_at TEXT NOT NULL,       -- legacy column; kept == created_at, no longer used
  deleted_at TEXT                 -- soft delete; every read filters IS NULL
);

-- Extra photos on a moment (up to 6), in order. entries.media_key == the first.
CREATE TABLE entry_media (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL,
  media_key TEXT NOT NULL,
  position INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

-- One reaction per (entry, person) on moments and songs. Emoji set in lib/reactions.ts.
CREATE TABLE reactions (
  entry_id TEXT NOT NULL,
  person TEXT NOT NULL,           -- 'publisher' | 'consumer'
  emoji TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (entry_id, person)
);

-- Comments on any entry or list item (entry_id holds either id). Soft-deleted;
-- only the author may remove one.
CREATE TABLE comments (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL,
  author TEXT NOT NULL,           -- 'publisher' | 'consumer'
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

-- A list the two of you make. labels/fields are JSON arrays of text.
CREATE TABLE lists (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  emoji TEXT,
  labels TEXT NOT NULL DEFAULT '[]',   -- e.g. ["want to go","been"]
  fields TEXT NOT NULL DEFAULT '[]',   -- extra things to note on each item, e.g. ["Area","Link"]
  stars INTEGER NOT NULL DEFAULT 1,    -- 1 = each person rates items 1–5
  blind INTEGER NOT NULL DEFAULT 1,    -- 1 = the other's stars stay hidden until you rate
  pinned INTEGER NOT NULL DEFAULT 0,   -- 1 = shown in the menu under its own title
  ticks INTEGER NOT NULL DEFAULT 0,    -- 1 = each item has a checkbox (one tick, shared)
  created_by TEXT,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

-- One thing on a list. fields = JSON object { field name: text }.
CREATE TABLE list_items (
  id TEXT PRIMARY KEY,
  list_id TEXT NOT NULL,
  title TEXT NOT NULL,
  label TEXT,                          -- one of the list's labels, or null
  note TEXT,
  fields TEXT NOT NULL DEFAULT '{}',
  done_at TEXT,                        -- ticked off: when, and
  done_by TEXT,                        -- by whom; null = not ticked
  created_by TEXT,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

-- One row per (list item, person).
CREATE TABLE item_ratings (
  item_id TEXT NOT NULL,
  person TEXT NOT NULL,                -- 'publisher' | 'consumer'
  rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (item_id, person)
);

-- Dates that matter to both of you. date = calendar day YYYY-MM-DD; repeats=1 yearly.
CREATE TABLE shared_dates (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  repeats INTEGER NOT NULL DEFAULT 1,
  note TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

-- When each person last looked at each section: 'noticing', 'jukebox', 'dates',
-- 'list:<id>'; '*' = when their count began. Read only for that person.
CREATE TABLE last_seen (
  person TEXT NOT NULL,           -- 'publisher' | 'consumer'
  section TEXT NOT NULL,
  seen_at TEXT NOT NULL,
  PRIMARY KEY (person, section)
);

-- Failed sign-ins: key = IP address, or '*' for the app-wide count.
CREATE TABLE login_attempts (
  key TEXT PRIMARY KEY,
  failures INTEGER NOT NULL,
  window_start TEXT NOT NULL      -- first failure of the current 15-minute window
);

```

`deliver_at` is intentionally retained so existing rows and inserts keep working,
but it carries no meaning anymore — it is always set equal to `created_at`, and
nothing filters on it. Sorting/“time ago” use `created_at`.

### Column Usage Per Channel

| Column         | Moments (noticing)            | Songs (jukebox)             |
| -------------- | ----------------------------- | --------------------------- |
| `content`      | The caption ('' if none on photo/voice; early rows hold a filename) | Spotify/YouTube URL |
| `content_type` | `text`, `photo`, or `voice`   | `link`                      |
| `note`         | Legacy only (form no longer sets it) | Optional ("listen at 2:30") |
| `media_key`    | R2 key for photo/voice (first photo) | null                 |
| `created_by`   | Person who added it           | Person who added it         |

A database that has been in use since before Lists may still hold rows and
columns from sections that have been retired. The app reads only the channels
above; every read that is not already for one channel filters on them.

## D1 Client (`lib/d1.ts`) and DB (`lib/db.ts`)

`queryD1(sql, params)` runs a statement on the `DB` binding
(`env.DB.prepare(sql).bind(...).all()`, with `env` from `cloudflare:workers`)
and returns the rows. `undefined` parameters are sent as NULL, because D1
refuses them.
`db` is a Drizzle client built on the sqlite-proxy driver that routes generated
SQL through `queryD1`. Use `db` (Drizzle) in routes; `queryD1` is the low-level
escape hatch.

**Anything that imports `db` is server-only.** A `'use client'` component that
imports a value from such a module pulls the database into the browser build,
and the build fails (`cloudflare:workers` cannot be resolved there). Constants
both sides need live in `lib/shared.ts`; type-only imports are fine.

D1 allows at most **100 bound parameters per statement**. Any `IN (...)` over a
list that can grow (a long list, a page of moments) must go through
`inBatches()` in `lib/chunk.ts`; the attach helpers already do.

## R2 Client (`lib/r2.ts`)

`putMedia(key, body, contentType, size)` and `getMedia(key, requestHeaders)`
use the Worker's `MEDIA` binding. Moments use R2 for photos and voice. Songs
store URLs; list items carry no media.

R2 layout: `for-you-media/noticing/photo-<uuid>.jpg` and `.../voice-<uuid>.m4a`.

`/api/media/:key` only serves keys that match `lib/mediaKeys.ts`
(`noticing/<photo|voice|file>-<id>.<ext>`, extension
case-insensitive so early `.JPG` uploads still load). Every route that stores a
key (`/api/entries`) checks it
with the same helper.

**Media is served by the app, behind sign-in.** `/api/media/:key` streams the
file from the bucket: `Range` requests get a 206 (audio seeking needs them),
`If-None-Match` gets a 304, and the response is `Cache-Control: private,
immutable` because a key never gets new contents. Uploads are served from the
app's own address, so every response also carries `X-Content-Type-Options:
nosniff` and a `sandbox` Content-Security-Policy: whatever the bytes are, they
never run as a page.

**Uploads stream through the app.** The browser POSTs the file itself as the
request body to `/api/upload?name=…` (`uploadTo()` in
`lib/uploadClip.ts`). The route caps files at 30 MB on the declared
`Content-Length`, accepts only image/audio (falling back to the extension when
the browser sends no MIME type), and pipes the body into the bucket without
holding it in memory. `putMedia` wraps it in a `FixedLengthStream`, so the
write fails unless exactly the declared number of bytes arrive.

Photos are compressed **in the browser** before upload (`lib/compressImage.ts`:
longest side 2000px, JPEG at 0.85, EXIF rotation applied). Only the compressed
copy is stored — the original never leaves the phone. A photo the browser
cannot decode is uploaded as-is only if it is JPEG/PNG/WebP/GIF; anything else
(HEIC in Chrome) is refused with a message, so nobody gets an empty box.

## Auth

No user accounts. Two passwords stored as environment variables:

- `PUBLISHER_PASSWORD` → identity `publisher`
- `CONSUMER_PASSWORD`  → identity `consumer`

Both identities have the **same full access**. The role string only records which
person is logged in, so the app can attribute what each adds and rates. Display names live in
`lib/people.ts`, which reads them from `NEXT_PUBLIC_PUBLISHER_NAME` and
`NEXT_PUBLIC_CONSUMER_NAME` at build time (the examples below use "Rohan" and
"Ananya"; unset, they show as "Person One" / "Person Two"); a card with stars
shows both people's names, with the logged-in person's row marked "(you)".

### Flow

1. User enters a password on `/`.
2. `POST /api/auth` validates it, determines the role, and sets an httpOnly,
   signed-JWT cookie (`foryou-session`, 90-day expiry). Returns `{ role }`.
   The login page then goes to `/home`.
3. `proxy.ts` (Next.js 16's name for middleware) requires a valid session cookie for every non-public path
   (`/` and `/api/auth` are public; static files with an extension outside
   `/api/` are skipped). **Every `/api/*` path needs a session**, including
   `/api/media/…jpg` — the file-like name does not exempt it. Any valid session
   may reach every page and API route — there is no role-based gating.
   Before anything else, a request for `www.<address>` is redirected (308) to
   `<address>`, so there is one address, one cookie, one home-screen install.
   Every answer `proxy.ts` gives also carries `X-Robots-Tag: noindex, nofollow`,
   and the root layout sets the matching `robots` meta tag: the app is kept out
   of search engines.
4. `POST /api/logout` clears the cookie.
   Sign-in is rate limited in D1 (`lib/loginLimit.ts`, table `login_attempts`):
   10 wrong passwords from one IP within 15 minutes, or 100 app-wide, answer
   429 until the window ends; a correct sign-in clears that IP's count. The IP
   is `CF-Connecting-IP`, which Cloudflare sets itself on every request and a
   caller cannot fake. `X-Forwarded-For` is never read.
   Passwords are compared in constant time (`lib/passwords.ts`, kept out of
   `auth.ts`, which `proxy.ts` imports and which stays free of Node-only modules).
5. In API handlers, `getRoleFromRequest(request)` reads the cookie to find the
   current person (who added, rated, reacted or commented).

## API Routes

All require a valid session except `POST /api/auth`.

```
POST   /api/auth                 → { role }, sets foryou-session cookie (429 when locked out)
POST   /api/logout               → clears cookie
GET    /api/me                   → { role, lists: [{ id, title, emoji }], news: { noticing, jukebox,
                                    dates, lists: [{ id, title, emoji, count }] } } (who is viewing,
                                    the lists pinned to the menu, and how much the other person
                                    has added to each section since the viewer last looked)
POST   /api/seen                 → { section: noticing | jukebox | dates | list:<id> } marks it
                                    looked at now → { since }: when the viewer last looked
GET    /api/home                 → { viewer, moments[3], songs[3], lists[], dates[] } — one round
                                    trip for the Home page. Each of lists[] is { list, total,
                                    latest[3] (pinned lists only), awaiting:{count,sample[]} };
                                    items obey the blind rule; `awaiting` = what the viewer has
                                    not rated yet on a list with stars.
                                    With ?today=YYYY-MM-DD&offset=<minutes ahead of UTC> it also
                                    carries onThisDay:{ moments[], songs[] }: what was added on
                                    that day and month in an earlier year (up to 6, newest first),
                                    by the viewer's own calendar. 29 Feb counts on 28 Feb in a
                                    year without one.

POST   /api/entries              → create an entry { channel, contentType, content, note?, mediaKey?, mediaKeys? }
                                    channel = noticing | jukebox;
                                    mediaKeys: up to 6 photo keys on a photo moment
GET    /api/entries[?channel=]   → list entries (all, or by channel), newest first
PATCH  /api/entries/:id          → { content?, note? } changes a moment's caption or a song's link
                                    and note; only what is sent changes. A song stays a web link, a
                                    words-only moment keeps some words. Media, reactions, comments,
                                    who added it and when are untouched
DELETE /api/entries/:id          → soft-delete any entry (stamps deleted_at; reactions and comments kept)
POST   /api/entries/:id/restore  → clear deleted_at, bring it back from the Trash
GET    /api/trash                → every removed moment and song, most recently removed first
POST   /api/entries/:id/reaction → { emoji } sets/switches this person's reaction on a
                                    moment or song; same emoji again (or null) clears it.
                                    → { reactions: { publisher?: '❤️', consumer?: '😂' } }
GET    /api/entries/:id/comments → { locked, count, comments[] }. :id is an entry or a list
                                    item. On a blind-list item the viewer has not rated,
                                    locked=true and comments=[] (count kept).
POST   /api/entries/:id/comments → { body } → the new comment (403 on an unrated blind-list item)
DELETE /api/comments/:id         → soft-delete YOUR OWN comment (403 otherwise)
GET    /api/entries/stats        → { noticing:{total}, jukebox:{total} }

GET    /api/feed[?limit&offset]  → all entries, newest first, paginated
GET    /api/feed/:channel[?limit&offset&before&beforeId]
                                 → entries for a channel (noticing | jukebox); moments carry
                                    mediaKeys[]; both carry reactions{} and commentCount.
                                    before=<createdAt>&beforeId=<id> returns only entries
                                    older than that one — the Moments page pages this way
                                    (a cursor, not an offset), so adds/removes between
                                    pages never skip or repeat a moment.

GET    /api/feed/:channel/months[?offset]
                                 → [{ month: 'YYYY-MM', count }] newest first: the months that have
                                    something, by the viewer's calendar (offset = minutes ahead of
                                    UTC). The Moments page jumps to one by asking the feed for
                                    before=<the end of that month>

GET    /api/search?q=words       → { q, moments[], songs[], items[], dates[], totals{} }: what holds
                                    every word, whatever its case or accents. Searched: a moment's
                                    caption, a song's link and note, a list item's title, note,
                                    label and extra fields (each with listId/listTitle, never
                                    stars), a date's title and note. Not comments, nothing removed.
                                    The newest 20 of each kind; totals say how many matched. Under
                                    two letters finds nothing

GET    /api/year?year&offset     → { year, years[], counts{ moments, photos, voice, songs, items,
                                    ticked, dates, reactions, comments }, people{ role: { moments,
                                    songs, items } }, busiestMonth, busiestDay, emoji[], first,
                                    favourites[≤3], photos[≤9], bothLoved{ total, items[≤8] },
                                    lists[≤5] }: that calendar year where the viewer is (offset =
                                    minutes ahead of UTC). Counts and the viewer's own things
                                    only; no stars are sent, and "both loved" is worked out from
                                    what the blind rule lets this viewer see

GET    /api/lists[?deleted=1]    → every list, oldest first, each with { total, awaiting }
                                    (awaiting = items the viewer has not rated; 0 without stars)
POST   /api/lists                → { title, emoji?, labels?: text[] (≤8), fields?: text[] (≤6),
                                    stars?: bool (default true), blind?: bool (default true;
                                    always false without stars), pinned?: bool (default false),
                                    ticks?: bool (default false) }
GET    /api/lists/:id            → { list, items[] } newest first; each item carries
                                    { votes, avg, revealed, theyRated, commentCount }. On a blind
                                    list, votes/avg come back empty until the viewer has rated
                                    the item themselves (see Lists and Ratings).
PATCH  /api/lists/:id            → change settings; only what is sent changes. 409 when it would
                                    un-blind a list that still has an item rated by one person
DELETE /api/lists/:id            → soft-delete the list (its items go with it and come back with it)
POST   /api/lists/:id/restore    → bring it back
POST   /api/lists/:id/items      → { title, label? (one of the list's), note?, fields?: { name: text } }
                                    fields the list does not have are dropped
GET    /api/items?deleted=1      → every removed list item, each with listTitle
PATCH  /api/items/:id            → { title?, label?, note?, fields? } changes what it says; only what
                                    is sent changes, an empty value clears it. Stars, comments, who
                                    added it and when are untouched
DELETE /api/items/:id            → soft-delete (stars and comments kept)
POST   /api/items/:id/restore    → bring it back
POST   /api/items/:id/done       → { done: bool } ticks or unticks → { doneAt, doneBy }. One tick,
                                    shared; ticking again keeps the first. 404 on a list without
                                    checkboxes
POST   /api/items/:id/rating     → upsert current person's stars { rating: 1-5 }
                                    → { votes: {role:rating}, avg }; 404 on a list without stars

ANY    /api/x/:extension/…       → handed to that extension's server.ts (404 when there is none)

POST   /api/import               → { kind: entries | lists | items | dates, rows[] } one piece of a
                                    downloaded copy (rows as /api/export gives them; an item also
                                    carries its listId) → { added{}, existing, skipped }. Adds only
                                    what is missing, by id; never changes or removes. At most 40
                                    rows a piece (413 beyond). { kind: 'extension', id, data } is
                                    handed to that extension's importData
POST   /api/import/media         → { keys[] (≤25) } → { missing[] }: which files the bucket lacks
PUT    /api/import/media?key     → body = the file → 201 { key }, or 200 { key, kept: true } when
                                    it was there. Only this app's keys; never writes over a file
GET    /api/export               → { format, version, exportedAt, exportedBy, entries[], lists[] (each
                                    with items[]), dates[], extensions{}, media[] }: everything the
                                    viewer can see, with ids, authors and times, so it could be read
                                    back in. Nothing removed is in it. On a blind list an item the
                                    viewer has not rated has no ratings and no comments, and carries
                                    withheld: true

GET    /api/dates[?deleted=1]    → shared dates (soonest date first; ?deleted=1 = the removed ones)
POST   /api/dates                → { title, date: 'YYYY-MM-DD', repeats?: bool (default true), note? }
PATCH  /api/dates/:id            → { title?, date?, repeats?, note? }; only what is sent changes
DELETE /api/dates/:id            → soft-delete
POST   /api/dates/:id/restore    → bring it back

POST   /api/upload?name          → body = the file itself (Content-Type + Content-Length required)
                                    → { mediaKey }. 30 MB cap
GET    /api/media/:key           → the file, from R2 (200 / 206 for Range / 304)
```

## No Delivery Logic — Everything Is Immediate

There is no `deliver_at` calculation, no scheduling, no crons, no background
workers. On create, `created_at` and `deliver_at` are both set to "now", and read
endpoints return everything (no time filtering). What one person adds, the other
sees on their next load.

## Lists and Ratings

A list is whatever the two of them are deciding on together. Either person
makes one from the Lists page (a few starting points — places to eat, films
and shows, trips, shopping — or from nothing) and can change its settings later:

- **title** and optional **emoji**;
- **labels** — at most one per item ("want to go" / "been"); they become the
  filter chips and are counted in the stats. Colours go by position
  (`labelStyle()` in `lib/lists.ts`);
- **extra fields** — short named things to note on each item ("Area",
  "Link"); a value that is a whole web address shows as a link;
- **stars** — each person rates every item 1–5;
- **blind** — the other person's stars stay hidden until you rate (below);
- **ticks** — each item gets a checkbox, for shopping, packing, errands.
  There is one tick per item, shared: either person ticks or unticks it, and
  the card says who ticked it. On the list's page what is ticked off sinks
  below what is not, in whichever sort is on;
- **pinned** — the list appears in the menu under its own title, and its
  latest three items on Home.

Ratings are stored per person in `item_ratings` (one row per
`(item_id, person)`, upserted on change). `ItemCard` shows the viewer's own
stars as interactive, the other person's as read-only, plus the average. A
list's page can sort by Recent or Top rated, filter by label, and search.

### Blind Until You Rate

On a blind list you cannot see the other person's stars for an item until you
have rated it yourself — so neither anchors on the other. This is enforced
**server-side** in `lib/ratings.ts` (`attachRatings`, used by `/api/lists/:id`
and `/api/home`): for an item the viewer has not rated, the response carries
`votes: {}` and `avg: null`, so the other person's score never reaches the
browser at all. The average is withheld too, because with only one rating cast
the average *is* that rating.

Each item therefore also carries:

- `revealed` — can this viewer see the stars (they rated it, or the list is
  not blind)?
- `theyRated` — has the other person rated it? Only the *fact*, never the score,
  so the card can say "rated — hidden until you rate" instead of "no rating yet".

The **blind** setting itself cannot be used to peek. Either person can switch
it on at any time, but `PATCH /api/lists/:id` refuses (409) to switch it off —
or to switch stars off, which does the same — while any item on the list,
removed ones included, has been rated by only one person.

Rating unlocks an item immediately: `POST /api/items/:id/rating` returns the
full `{ votes, avg }`, and the card flips to revealed without a reload. "Sort:
Top rated" puts revealed items first (by average) and leaves still-hidden ones
in recent order below, so the ordering itself gives nothing away.

### Per-Person Stats

A list's page tops out with one stat card per person (viewer first, marked
"(you)"): how many items they added, the split by label, and the average
rating of their items. That average is computed **only over the items the
viewer can already see the stars on** — folding in the hidden ones would leak
them in aggregate. The cards always count every item, whatever filter is on.

## Extensions

`web/extensions/` is gitignored. Each folder in it is an extension, built in
only when it is there (`import.meta.glob` in `lib/extensions/client.ts` and
`server.ts`). `client.tsx` may add a menu section with a page at `/x/<id>`, a
panel on a list's page, something on each item card, and a card on Home
(`components/ExtensionSlots.tsx`); `server.ts` answers `/api/x/<id>/…` for a
signed-in person, and may add what it keeps to a downloaded copy (`exportData`) and read it back (`importData`). An extension's migrations and tests run with the app's, and
`npm run deploy` copies the folder into the clean build. `EXTENSIONS.md` is the
guide. Hook names stay generic — nothing in the app knows what any particular
extension is for.

## UI / Design

One warm, personal, responsive design for both people (the old dark "publisher"
theme is gone).

- Light cream background (`cream-100` / `cream-50`), warm accent (`warm-600`).
- **Dark follows the device.** Every colour the app is drawn in (`white`,
  `gray-*`, `cream-*`, `warm-*`) is a CSS variable: `tailwind.config.cjs`
  maps the class names to `--c-*`, and `globals.css` sets them once for
  light and once under `prefers-color-scheme: dark` (a brown-black page,
  cards a step lighter, the gray scale turned over so `gray-800` is still
  "strong ink"). No component has a `dark:` class and there is no switch in
  the app. So: use those class names and a new screen is right in both;
  `bg-white` means "the card surface", `text-white` stays white (it sits on
  a button or a photo). A colour from outside the set (the label chips'
  pink/blue/amber/emerald/violet, `text-red-500`) needs its dark value added
  to the block in `globals.css`.
- Serif (Crimson Text) for titles/content headings; sans (DM Sans) for chrome.
- Rounded cards, soft shadows, generous whitespace.
- Mobile-first; containers cap at a comfortable reading width and scale up on
  desktop. List cards tile into a responsive grid on wider screens.
- Shared `AppHeader`. On `sm` and up: a top text nav, **Home · Moments · Songs ·
  (each pinned list, by title) · Lists · Dates** (· extension
  sections) + Trash + Sign out. On phones: the top bar shows the wordmark
  and a fixed **bottom bar** carries Home · Moments · Songs · (the first pinned
  list, or Lists when none is pinned) · More, where More opens a small menu
  with the other pinned lists, Lists, Dates, extension
  sections, Trash, and Sign out. Search is a magnifying glass in the top bar
  at every width. Pinned lists come from `/api/me`; the last
  answer is kept in `localStorage` so the menu does not shift after each page
  load. `globals.css` pads `main` on phones so content clears the bar and the
  iPhone home indicator.
- Each page has an inline, collapsible "+ Add …" form. Every card has a subtle
  delete (✕) and, on its own page, an edit (✎) that opens its words in place:
  a moment's caption, a song's link and note, a date, a list item. Either
  person can change anything; nothing records that it was edited. Relative
  timestamps ("3 days ago") come from `created_at`.
- **Nothing pretends to have saved.** Lists load through `lib/getJson.ts`; a
  failed load shows `LoadFailed` ("Couldn’t load this just now · Try again"),
  never an endless "Loading…" or a false "nothing here yet". Stars, reactions,
  comments, adds and removes are undone on screen and say so when the server
  did not confirm them. Cards re-sync from their props, so a reloaded list
  shows the other person's newer ratings/reactions/comment counts.
- Cancel on Moments really cancels while photos are uploading (the
  form checks before it posts); on the quick forms Cancel is disabled while
  saving.

### New Since You Last Looked

The app remembers, per person, when they last opened Moments, Songs, Dates and
each list (`last_seen`, `lib/news.ts`). What the **other** person has added
since shows as a dot on that place in the menu, a card at the top of Home
("New from Ananya since you last looked": 1 moment · 2 on Places to eat), a
line on the list's card on the Lists page, and a small "New" mark on the cards
themselves the first time the section is opened afterwards. Opening a section
is what clears it (`POST /api/seen`, sent once per page load by
`useIsNew()`); seeing something on Home does not.

Only additions count: not edits, comments, stars or ticks, and never your own.
A person's count begins the first time the app asks for it, so nothing from
before is "new".

It is each person's own. The marks are read only for the person they belong
to; no route, and no downloaded copy, tells one of you when or whether the
other has looked at anything. This is not a read receipt.

### Reactions

Moments and songs carry a small emoji row (❤️ 😂 😢 😮). Each person can have
one reaction per entry: tap to set, tap another to switch, tap the same one to
take it back. The other person's reaction shows beside their name. List items
have no reactions — they have stars.

### Comments

Every card has a "💬 n" toggle that opens an inline thread with a box to add
to it. Either person can comment on anything; you can remove **only your own**
comment (soft-deleted). On a blind list, an item's thread is locked until you
have rated it yourself — a comment like "I gave it 5" would break the blind rule — but the
count always shows ("2 comments · rate to read"). Enforced server-side in
`/api/entries/:id/comments` for both reading and writing.

### Nothing Is Ever Hard-Deleted

Removing anything stamps its `deleted_at`. Every read filters on
`deleted_at IS NULL`, so it vanishes from the app, but the row and its stars,
reactions and comments stay. The **Trash** page (`/trash`) lists what was
removed — moments, songs, whole lists, single list items, dates — and
restores each with one tap. A removed list takes its items out of sight with
it and brings them all back. There is no permanent delete anywhere in the app.

### Install to Home Screen

`app/manifest.ts` serves a web manifest (standalone display, start at `/home`,
cream theme) and `layout.tsx` carries the Apple web-app metadata and
`apple-touch-icon`, so either phone can "Add to Home Screen" and open the app
full-screen. Icons in `public/icons/` are rasterised from `app/icon.svg` with
a solid heart (ImageMagick's SVG renderer drops gradients). No service worker,
no offline mode — the app still needs a connection.

### Pages

- **Login (`/`)** — centered warm card: the app's name, its one line (`APP_TAGLINE`), a password box; on success → `/home`. An already signed-in
  visitor to `/` is redirected to `/home` by `proxy.ts`.
- **Home (`/home`)** — "Good evening, Rohan"; a card per list that has things
  still waiting for your stars (tap → that list); the next shared date; "On
  this day" (moments and songs added on today's date in earlier years, shown
  only when there are some); the latest three moments and songs, and the latest three items of each pinned
  list, each with a link to its section. At the very bottom, quiet links to
  the year so far and to Download a copy.
- **Moments (`/feed`)** — add a moment: one caption box plus up to 6 photos or a
  voice note. The voice note is recorded in the page (`lib/recording.ts`: up
  to 5 minutes, MP4 audio where the browser can make it, else WebM; it can be
  played back before sharing) or picked as an audio file; where the browser
  cannot record, only the file picker shows. The caption is `content` (may be empty on a media-only moment);
  `lib/moments.ts` decides what to print and hides the filename placeholders
  early rows carry;
  reverse-chronological feed. One photo shows full-width; several tile into a
  grid and open a full-screen viewer. "Show more" pagination. With moments in
  more than one month, a "Jump to" picker starts the feed at the end of the
  chosen month ("March 2026 and earlier") instead of at the newest.
- **Songs (`/songs`)** — add a song; each card auto-embeds the player (Spotify,
  YouTube via youtube-nocookie, Apple Music) from the pasted link, with an
  "Open in …" link underneath; unknown links fall back to a plain link.
- **Search (`/search`)** — the magnifying glass in the top bar. One box;
  results come as you type, grouped: Moments, Songs, On your lists, Dates.
  Moments, songs and dates show as their usual cards; something on a list is
  a line that opens that list with its own search box filled in
  (`/lists/:id?q=…`). The search is in the address (`/search?q=…`), so Back
  returns to it. Matching happens on the server in code, not in SQL
  (`matchesWords()` in `lib/lists.ts`): SQLite's LIKE does not fold accents.
- **The year (`/year`, `/year?y=2025`)** — linked quietly from the bottom of
  Home ("The year so far"). How many moments, photos, voice notes, songs,
  things on lists and dates were added that year; the busiest month and
  day; reactions and comments; who added what; up to nine photos picked
  evenly from across the year; the first moment; the three that drew the
  most reactions and comments; what you both rated 4 or 5; which lists
  grew. Buttons step between the years that have anything. Every line is a
  count or one of your own things, picked by a fixed rule
  (`lib/yearReview.ts`): nothing is written or summarised by a machine.
- **Download a copy (`/download`)** — one button that saves a zip: `data.json`
  (what `/api/export` gives, plus `missingMedia`) and every photo and voice
  note as `media/<key>`. The zip is put together in the browser
  (`lib/backup.ts`, `lib/zip.ts`): the page fetches each file from
  `/api/media`, three at a time, so the Worker never holds or checksums the
  media. A file that is no longer in the bucket is listed and skipped; any
  other failure stops the download and says so. It holds only what the person
  downloading can see: the Trash is left out, and so is whatever a blind list
  still hides from them.
- **Put a copy back (`/import`)** — linked from the Download page. Pick a zip
  made by Download a copy; the page shows what it holds, then "Add what is
  missing". The rule (`lib/importData.ts`): everything is matched by its own
  id (stars and reactions by whose they are); what is already in the database
  is left exactly as it is, whether in view or in the Trash, and nothing is
  ever changed or removed, so a second run adds nothing. It works into an
  empty install or the one in use. The zip is opened in the browser
  (`lib/restore.ts`, `unzip()`); photos and voice notes go back first, under
  the keys they had (only the ones the bucket lacks, never over a file that
  is there), then the rows in pieces small enough for one request each. Every
  row is checked as the app's own forms would check it; one that does not
  pass is left out and counted. A copy can hold things added by either
  person, so reading one in can add rows under either name: a copy is trusted
  as much as a sign-in is, and comes from someone who has one. A run that
  stops part-way can be run again.
- **Dates (`/dates`)** — the days that matter to both of you: title, calendar
  date, yearly or once, note. Cards show the next occurrence, a countdown
  ("in 3 weeks", "Today — the 7th!"), and sink past one-offs to the bottom.
  All calendar maths runs in the browser on the local date (`lib/dates.ts`),
  so no time zone ever shifts a date by a day. 29 Feb falls on 28 Feb in
  non-leap years.
- **Lists (`/lists`)** — every list as a card (how many things, how many are
  waiting for your stars, whether it is in the menu) and "+ Make a list".
- **A list (`/lists/:id`)** — add to it (a repeat is pointed out as you type);
  per-person stat cards; a search box that matches the title, note, label and
  extra fields (client-side, every word must match, accent-insensitive);
  filter All / each label / ★ Both love (what you have both rated 4 or 5,
  computed client-side from revealed stars, so it can never leak a hidden
  rating); sort Recent/Top. Each card has the 1–5★ widget (on a blind list the
  other person's row stays hidden until you rate) and a footer: "Added by
  Rohan · 3 days ago". The ✎ on a card opens the same boxes filled
  in, to change its title, label, extra fields or note; either person can
  change anything, and its stars and comments stay. "List settings" changes the
  list or removes it.

## Settings

```
# Secrets — on Cloudflare (cf workers secrets update …); web/.dev.vars locally
PUBLISHER_PASSWORD
CONSUMER_PASSWORD
JWT_SECRET

# Build/deploy settings — web/.env (gitignored), read by scripts/deploy.mjs,
# cloudflare.config.ts and the build
NEXT_PUBLIC_PUBLISHER_NAME=Rohan     # display names, inlined at build time
NEXT_PUBLIC_CONSUMER_NAME=Ananya
NEXT_PUBLIC_APP_NAME=Our Place        # optional; unset = "Just the Two of Us" (lib/appName.ts)
NEXT_PUBLIC_APP_SHORT_NAME=Our Place  # optional; the home-screen label
NEXT_PUBLIC_APP_TAGLINE=Ours alone    # optional; the line under the name on the sign-in page; unset = "A shared space for two"
APP_DOMAINS=example.com,www.example.com   # optional; unset = workers.dev address
WORKER_NAME / D1_DATABASE_NAME / R2_BUCKET_NAME   # optional overrides
```

Server code reads secrets from `process.env` (the Worker has
`nodejs_compat`). The database and bucket are bindings, found by name: no
account ID, database ID or API token appears anywhere in the repository.

## Build, Run, Deploy

See `DEPLOY.md`. In short:

```bash
cd web && npm install
npm run dev          # local, in Cloudflare's runtime, simulated D1 + R2 (port 3001)
npm run db:local     # apply migrations to the local database
npm test             # unit tests (Node, in-memory SQLite)
npm run deploy       # the only way to deploy: main as it is on the remote
```

Tests run the route handlers under Node with the real `next` package (a dev
dependency, for its types and for this); production runs them through vinext's
own `next/*` shims inside workerd. `npm run preview` is the check that exercises
the real thing.

## Out of Scope

- Push notifications
- Read receipts / "who saw what" ("new since you last looked" is each person's own and never shown to the other)
- Per-entry ownership or edit history (either person can add or remove anything)
- Photos or voice on list items
- A native mobile app (responsive web only, installable to the home screen)
- Offline mode / service worker
- OG scraping for songs (players are embedded from the URL shape alone, no fetching)
- Thumbnails / multiple image sizes (photos are compressed once, in the browser)
- Analytics

## Design Notes

It's a gift and a shared private space — it should feel personal and warm, never
like a product. No tech vocabulary in the UI (no "entries", "queue", "channel").
Just moments, songs, and lists. The two people share one
experience; the only thing that differs between them is which row of stars is
theirs to set (marked "(you)").

IMPORTANT : commit to git from time to time
DO: Ask me all your clarifications
DONT: Make assumptions on my behalf
