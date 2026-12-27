import { NextRequest, NextResponse } from 'next/server';
import { getRoleFromRequest } from '@/lib/auth';
import { yearReview } from '@/lib/yearReview';

export const dynamic = 'force-dynamic';

// A year looked back on: GET /api/year?year=2026&offset=<minutes ahead of UTC>
// Counts, who added what, the busiest month and day, and a few of your own
// things picked by plain rules. See lib/yearReview.ts.
export async function GET(request: NextRequest) {
  const viewer = await getRoleFromRequest(request);
  if (!viewer) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const year = Number(request.nextUrl.searchParams.get('year'));
  if (!Number.isInteger(year) || year < 2000 || year > 2200) {
    return NextResponse.json({ error: 'year must be a year' }, { status: 400 });
  }
  return NextResponse.json(await yearReview(viewer, year, request.nextUrl.searchParams.get('offset')));
}
