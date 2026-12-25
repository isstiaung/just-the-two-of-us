import { NextRequest, NextResponse } from 'next/server';
import { getRoleFromRequest } from '@/lib/auth';
import { serverExtensions } from '@/lib/extensions/server';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ ext: string; path?: string[] }> };

// /api/x/<extension>/<path…> — handed to that extension, for a signed-in
// person only. No extension by that name, or one that does not answer this
// path, is a plain 404.
async function handle(request: NextRequest, { params }: Context) {
  const { ext, path = [] } = await params;
  const role = await getRoleFromRequest(request);
  if (!role) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const response = await serverExtensions.get(ext)?.api?.(request, { path, role });
  return response ?? NextResponse.json({ error: 'Not found' }, { status: 404 });
}

export { handle as GET, handle as POST, handle as PATCH, handle as PUT, handle as DELETE };
