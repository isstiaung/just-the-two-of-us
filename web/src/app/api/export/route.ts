import { NextRequest, NextResponse } from 'next/server';
import { getRoleFromRequest } from '@/lib/auth';
import { buildExport } from '@/lib/exportData';

export const dynamic = 'force-dynamic';

// Everything this person can see, as one object (see lib/exportData.ts). The
// Download page puts it in a zip together with the photos and voice notes,
// which it fetches one by one from /api/media.
export async function GET(request: NextRequest) {
  const viewer = await getRoleFromRequest(request);
  if (!viewer) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json(await buildExport(viewer), { headers: { 'Cache-Control': 'no-store' } });
}
