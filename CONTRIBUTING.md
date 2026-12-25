# Contributing

Pull requests are welcome: fixes, and features that suit a private space
shared by two people.

For anything bigger than a fix, open an issue first and say what you want to
change. It saves you building something that doesn't fit.

## Getting it running

[Try it on your own machine](README.md#try-it-on-your-own-machine) in the
README covers it. No Cloudflare account is needed.

## What a pull request needs

- **Tests and types pass.** `npm test` and `npm run typecheck`, in `web/`. A
  change to a rule (ratings, comments, uploads, sign-in) comes with a test in
  `web/src/test`.
- **It builds.** `npm run build`. A browser component that imports from a file
  that touches the database breaks the build; shared constants live in
  `web/src/lib/shared.ts`.
- **Uploads, media and database changes were tried in the real runtime.**
  The unit tests run under Node. `npm run build` then `npm run preview` runs
  the app in Cloudflare's runtime locally; say in the pull request what you
  tried there.
- **Schema changes only add.** A new numbered file in `migrations/`, with new
  tables or columns. Nothing is renamed or dropped.
- **Comments say why, not what.**

## Ground rules

- **Two people, equal.** Both can add, see and remove everything. There are no
  roles, admins or permissions.
- **It stays private.** No analytics, no tracking, no third-party sign-in, and
  no service other than the owner's own Cloudflare account. Photos and voice
  notes are only served to someone who is signed in.
- **The blind rating is kept on the server.** On a blind list, the other
  person's stars, and anything that would give them away (an average, a
  comment), never reach the browser of someone who has not rated that thing
  yet.
- **Nothing is deleted for good.** Removing something marks it as removed, and
  it can be restored from the Trash.
- **The app speaks plainly.** No technical words on screen: moments, songs and
  lists, not entries, channels or records.
- **No real people in the repository.** Examples, tests and screenshots use
  made-up names (the docs use Rohan and Ananya). No real addresses, account
  IDs or domains.

## Something only you would want

If it is for your copy alone, it does not need to be a pull request. See
[`EXTENSIONS.md`](EXTENSIONS.md): an extension lives in a folder of your own
and is built into your copy only.

## Bugs

Use the bug report form. The phone or computer and the browser matter most,
because photo and voice handling differ between them.

## Licence

By contributing, you agree your work is released under the
[MIT licence](LICENSE), like the rest of the project.
