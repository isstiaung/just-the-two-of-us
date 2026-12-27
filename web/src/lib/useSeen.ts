'use client';

import { useCallback, useEffect, useState } from 'react';
import { useMe } from './useMe';

// One "I am looking at this" per section per page load, however many times
// the page asks: a second one would answer "you last looked just now".
const asked = new Map<string, Promise<string | null>>();
function look(section: string): Promise<string | null> {
  let promise = asked.get(section);
  if (!promise) {
    promise = fetch('/api/seen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ section }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => (typeof d?.since === 'string' ? d.since : null))
      .catch(() => null);
    asked.set(section, promise);
  }
  return promise;
}

type Thing = { createdBy?: string | null; createdAt: string };

// Tells the server this section is being looked at, and gives back a test for
// "is this new to me?": added by the other person since the last look. The
// marks stay for as long as the page is open, and are gone on the next visit.
// Pass null while the section is not known yet.
export function useIsNew(section: string | null): (thing: Thing) => boolean {
  const me = useMe();
  const [since, setSince] = useState<string | null>(null);
  useEffect(() => {
    if (section) look(section).then(setSince);
  }, [section]);
  return useCallback(
    (thing: Thing) => !!since && !!me && !!thing.createdBy && thing.createdBy !== me && thing.createdAt > since,
    [since, me]
  );
}
