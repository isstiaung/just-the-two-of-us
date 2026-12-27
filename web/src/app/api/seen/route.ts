import { NextRequest, NextResponse } from 'next/server';
import { getRoleFromRequest } from '@/lib/auth';
import { liveList } from '@/lib/listsDb';
import { markSeen } from '@/lib/news';

export const dynamic = 'force-dynamic';

const FIXED = ['noticing', 'jukebox', 'dates'];

// "I am looking at this section now": { section } is 'noticing', 'jukebox',
// 'dates' or 'list:<id>'. Answers { since }, when this person last looked, so
// the page can mark what the other has added in between. It is this person's
// own mark; the other person never sees it.
export async function POST(request: NextRequest) {
  const viewer = await getRoleFromRequest(request);
  if (!viewer) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const section = typeof body?.section === 'string' ? body.section : '';
  const known =
    FIXED.includes(section) || (section.startsWith('list:') && !!(await liveList(section.slice('list:'.length))));
  if (!known) return NextResponse.json({ error: 'Unknown section' }, { status: 400 });

  return NextResponse.json({ since: await markSeen(viewer, section) });
}
