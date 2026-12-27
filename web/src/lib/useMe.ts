'use client';

import { useEffect, useState } from 'react';
import type { Role } from './auth';
import type { News } from './news';

export type { Role, News };

// A list pinned to the menu.
export type NavList = { id: string; title: string; emoji: string | null };

type Me = { role: Role; lists: NavList[]; news: News };

const NO_NEWS: News = { noticing: 0, jukebox: 0, dates: 0, lists: [] };

// One request to /api/me per page load, shared by every hook and component.
// A failed answer is not kept, so the next thing that asks tries again.
let mePromise: Promise<Me | null> | null = null;
function loadMe(): Promise<Me | null> {
  mePromise ??= fetch('/api/me')
    .then((r) => (r.ok ? r.json() : null))
    .then((d) =>
      d?.role
        ? { role: d.role, lists: Array.isArray(d.lists) ? d.lists : [], news: { ...NO_NEWS, ...(d.news ?? {}) } }
        : null
    )
    .catch(() => null)
    .then((me) => {
      if (!me) mePromise = null;
      return me;
    });
  return mePromise;
}

// Who is looking, with the in-between states: undefined while asking, null
// when the answer could not be had.
export function useMeResult(): Me | null | undefined {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  useEffect(() => {
    loadMe().then(setMe);
  }, []);
  return me;
}

// Who is looking? Resolves from the session cookie via /api/me.
export function useMe(): Role | null {
  return useMeResult()?.role ?? null;
}

// What the other person has added since you last looked at each section.
// Nothing until the answer is in: a dot never shows on a guess.
export function useNews(): News {
  return useMeResult()?.news ?? NO_NEWS;
}

// The lists pinned to the menu. The last answer is remembered in the browser
// and shown at once on the next page, so the menu does not rearrange itself a
// moment after every page load.
const NAV_KEY = 'foryou-nav-lists';
export function useNavLists(): NavList[] {
  const [navLists, setNavLists] = useState<NavList[]>([]);
  useEffect(() => {
    try {
      const kept = JSON.parse(window.localStorage.getItem(NAV_KEY) ?? '[]');
      if (Array.isArray(kept)) setNavLists(kept);
    } catch {
      // Nothing remembered, or storage is off: the fresh answer is on its way.
    }
    loadMe().then((me) => {
      if (!me) return;
      setNavLists(me.lists);
      try {
        window.localStorage.setItem(NAV_KEY, JSON.stringify(me.lists));
      } catch {
        // Storage is off; the menu still works, it just fills in a beat later.
      }
    });
  }, []);
  return navLists;
}

// After pinning, unpinning, renaming or removing a list: ask again next time.
export function forgetMe() {
  mePromise = null;
}

export const otherOf = (role: Role): Role =>
  role === 'publisher' ? 'consumer' : 'publisher';
