// What an extension may provide. See EXTENSIONS.md for the guide.
//
// An extension is a folder, web/extensions/<id>/, that is not part of this
// repository. Whatever folders are there when the app is built are built in;
// with none, the app is exactly the app.
import type { ComponentType } from 'react';
import type { NextRequest } from 'next/server';
import type { Role } from '@/lib/auth';
import type { ItemView, ListView } from '@/lib/lists';

// extensions/<id>/client.tsx — default export. Everything is optional.
export type ClientExtension = {
  // A section of its own: a menu entry, and a page at /x/<id> (and below).
  section?: { label: string; Page: ComponentType<{ path: string[]; myRole: Role }> };
  // Shown on a list's page, above the items.
  ListPanel?: ComponentType<{ list: ListView; items: ItemView[]; myRole: Role }>;
  // Shown on each item's card on a list's page.
  ItemExtra?: ComponentType<{ list: ListView; item: ItemView; myRole: Role }>;
  // Shown on Home, under the greeting.
  HomeCard?: ComponentType<{ myRole: Role }>;
};

// extensions/<id>/server.ts — default export.
export type ServerExtension = {
  // Answers /api/x/<id>/<path…>. Only ever called for a signed-in person.
  // Return null for a path or method it does not handle (the caller gets 404).
  api?: (
    request: NextRequest,
    context: { path: string[]; role: Role }
  ) => Promise<Response | null> | Response | null;
  // What it keeps, for the Download page: anything JSON can hold. It goes
  // into data.json under extensions.<id>. Give only what `role` may see, and
  // nothing that has been removed.
  exportData?: (context: { role: Role }) => Promise<unknown> | unknown;
  // The other direction: `data` is what exportData once gave, read back from
  // a downloaded copy on the Import page. Add what is missing and leave what
  // is there alone; check it as you would anything a browser sends. What it
  // answers (say, how many were added) is passed back to the page.
  importData?: (data: unknown, context: { role: Role }) => Promise<unknown> | unknown;
};
