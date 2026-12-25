export class LoadError extends Error {}

// GET some JSON for a page. Throws a LoadError on anything short of a good
// answer (offline, a server error, a body that isn't JSON), so a page can show
// "couldn't load" instead of hanging on "Loading…" or treating an error body
// as its list. A 401 means the session ended: go back to the sign-in page.
export async function getJson<T>(url: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url);
  } catch {
    throw new LoadError('offline');
  }
  if (res.status === 401) {
    if (typeof window !== 'undefined') window.location.replace('/');
    throw new LoadError('signed out');
  }
  if (!res.ok) throw new LoadError(`status ${res.status}`);
  try {
    return (await res.json()) as T;
  } catch {
    throw new LoadError('unreadable answer');
  }
}
