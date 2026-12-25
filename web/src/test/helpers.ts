import { NextRequest } from 'next/server';
import { createSessionToken, type Role } from '@/lib/auth';

export type { Role };

// Builds a NextRequest the way the browser would send it, with a signed
// session cookie for the given person (or none).
export async function request(
  path: string,
  init: { method?: string; body?: unknown; as?: Role | null; form?: FormData } = {}
): Promise<NextRequest> {
  const headers = new Headers();
  if (init.as) {
    const token = await createSessionToken(init.as);
    headers.set('cookie', `foryou-session=${token}`);
  }
  let body: BodyInit | undefined;
  if (init.form) {
    body = init.form;
  } else if (init.body !== undefined) {
    headers.set('content-type', 'application/json');
    body = JSON.stringify(init.body);
  }
  return new NextRequest(`http://localhost${path}`, {
    method: init.method ?? (body ? 'POST' : 'GET'),
    headers,
    body,
  });
}

// Route handlers receive `{ params: Promise<...> }`.
export function params<T extends Record<string, string | string[]>>(p: T) {
  return { params: Promise.resolve(p) };
}

export async function json<T = any>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

// Shortcuts for seeding through the real API.
export async function createEntry(
  as: Role,
  body: Record<string, unknown>
): Promise<any> {
  const { POST } = await import('@/app/api/entries/route');
  const res = await POST(await request('/api/entries', { body, as }));
  if (res.status !== 201) throw new Error(`createEntry failed: ${res.status}`);
  return json(res);
}

// A list to put things on. Blind by default, like a new list in the app.
export async function createList(as: Role, body: Record<string, unknown> = {}): Promise<any> {
  const { POST } = await import('@/app/api/lists/route');
  const res = await POST(
    await request('/api/lists', {
      as,
      body: { title: 'Places to eat', labels: ['want to go', 'been'], fields: ['Area'], ...body },
    })
  );
  if (res.status !== 201) throw new Error(`createList failed: ${res.status}`);
  return json(res);
}

export async function addItem(
  as: Role,
  listId: string,
  title: string,
  extra: Record<string, unknown> = {}
): Promise<any> {
  const { POST } = await import('@/app/api/lists/[id]/items/route');
  const res = await POST(
    await request(`/api/lists/${listId}/items`, { as, body: { title, ...extra } }),
    params({ id: listId })
  );
  if (res.status !== 201) throw new Error(`addItem failed: ${res.status}`);
  return json(res);
}

export async function rate(as: Role | null, id: string, rating: number) {
  const { POST } = await import('@/app/api/items/[id]/rating/route');
  return POST(await request(`/api/items/${id}/rating`, { body: { rating }, as }), params({ id }));
}

// The list and its items, as that person sees them.
export async function openList(as: Role, id: string): Promise<{ list: any; items: any[] }> {
  const { GET } = await import('@/app/api/lists/[id]/route');
  return json(await GET(await request(`/api/lists/${id}`, { as }), params({ id })));
}

// created_at has millisecond resolution; seed rows a few ms apart when a test
// depends on their order.
export const tick = () => new Promise((r) => setTimeout(r, 3));
