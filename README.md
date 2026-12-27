# Just the Two of Us

A private web app for two people: one shared place for the small things you
notice for each other, the songs you send, the lists you are deciding on
together, and the dates that matter to both of you.

There are no accounts and no feed of strangers. Two passwords, one for each of
you, and everything either of you adds is there for the other the next time
they open it. It runs on your own Cloudflare account, so the photos and words
stay yours. You can give your copy a name of your own.

https://github.com/user-attachments/assets/af32deb8-be18-42ea-900e-9288e4a98fff

A 45-second look, with no sound: signing in, Home and what is waiting for
your stars, a moment, a song playing in the page, a list where the other's
stars stay hidden until you have rated, the Dates page, and bringing something
back from the Trash.

![The Home page: what is waiting for your stars, the next date coming up, and the latest moments](docs/screenshots/home-desktop.png)

<p align="center">
  <img src="docs/screenshots/home-phone.png" width="300" alt="Home on a phone">
  &nbsp;&nbsp;
  <img src="docs/screenshots/list-phone.png" width="300" alt="A list on a phone">
</p>

The people and places in the video and in these pictures are made up.

## What's in it

- **Moments.** A note, up to six photos, or a voice note: "I saw this and
  thought of you." When there are many, jump straight to any month.
- **Songs.** Paste a Spotify, YouTube or Apple Music link and it plays in the
  page.
- **Lists.** Places to eat, films to watch, trips to take, anything you are
  choosing between. A list has a title and, if you want them, labels, a few
  extra things to note on each entry, and stars. Each of you rates from one to
  five, and on a list you mark as blind **you can't see the other's stars
  until you've given your own**, so neither of you leans on the other. A
  filter shows what you both love. A list can be pinned to the menu under its
  own name, and can have checkboxes, for the kind you tick off: shopping,
  packing, errands.
- **Dates.** Anniversaries and one-off days, with a countdown to the next one.
- **Reactions and comments** on everything.
- **Change it later.** A caption, a song's link, a date, anything on a list:
  either of you can edit it.
- **New since you last looked.** A dot in the menu and a line on Home when the
  other has added something. It is yours alone: neither of you is ever told
  when, or whether, the other has looked.
- **Search.** One box across moments, songs, lists and dates.
- **Looking back.** What you added on this day in earlier years, and a page
  for each year: how much, the busiest month, the moments that drew the
  most, what you both loved. All of it is counted; none of it is written by
  a machine.
- **Nothing is deleted for good.** Removing something moves it to the Trash,
  and either of you can bring it back.
- **A copy to keep.** One button downloads everything you have added, photos
  and voice notes included, as a single zip file. The same file can be read
  back in, here or in a fresh install: it adds what is missing and leaves the
  rest alone.
- **On your phone's home screen.** Add it from the browser and it opens full
  screen, like an app.
- **Light or dark.** It follows your device.

It has no analytics, no notifications and no third-party sign-in. Photos and
voice notes are only served to someone who is signed in.

![A list: each of you rates one to five, and the other's stars stay hidden until you have rated it yourself](docs/screenshots/list-desktop.png)

## Try it on your own machine

You need [Node.js](https://nodejs.org) 22 or later. No Cloudflare account is
needed for this: the database and the photo storage are simulated locally.

```bash
cd web
npm install
cp .env.example .env            # the two names shown in the app
cp .dev.vars.example .dev.vars  # two passwords and a signing secret
npm run dev                     # http://localhost:3001
```

In a second terminal, once:

```bash
npm run db:local                # creates the tables
```

Then open http://localhost:3001 and sign in with either password from
`.dev.vars`.

## Run your own copy

You need a Cloudflare account. The app is one Worker, with a D1 database for
the words and an R2 bucket for photos and voice notes.
[`DEPLOY.md`](DEPLOY.md) walks through it: create the database and the bucket,
set the two passwords, deploy, and put it on your own address if you have one.

Deploys are done by hand with `npm run deploy`. Nothing deploys when code is
pushed or merged.

## How it's built

- `web/`: the whole app. Next.js (App Router) and React, built with
  [vinext](https://github.com/cloudflare/vinext) to run on Cloudflare Workers,
  styled with Tailwind CSS.
- `web/src/app`: the pages, and the API routes under `api/`.
- `web/src/lib`: the rules, such as the blind rating on lists, the sign-in
  limit and what counts as a valid upload, each with unit tests in
  `web/src/test`.
- `migrations/`: the database schema, as numbered SQL files.
- [`EXTENSIONS.md`](EXTENSIONS.md): how to add something that is yours alone
  (a section, a panel on a list) from a folder that never enters this
  repository.
- [`CLAUDE.md`](CLAUDE.md): a full description of the app, written for the AI
  coding assistant it was built with. It is also the most complete reference
  for a person: every table, every API route and the reasons behind the rules.

```bash
cd web
npm test            # unit tests
npm run typecheck   # TypeScript
npm run build       # the production build
```

## Contributing

Fixes and features that suit a private space for two are welcome. See
[`CONTRIBUTING.md`](CONTRIBUTING.md). To report a security problem, see
[`SECURITY.md`](SECURITY.md).

## Licence

[MIT](LICENSE).
