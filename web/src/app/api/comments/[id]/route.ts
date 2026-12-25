import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { comments } from '@/lib/schema';
import { and, eq, isNull } from 'drizzle-orm';
import { getRoleFromRequest } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// Remove your own comment. Soft delete, like everything else.
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const viewer = await getRoleFromRequest(request);
  if (!viewer) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const [comment] = await db
    .select()
    .from(comments)
    .where(and(eq(comments.id, id), isNull(comments.deletedAt)));
  if (!comment) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (comment.author !== viewer) {
    return NextResponse.json({ error: 'You can only remove your own comment' }, { status: 403 });
  }

  await db
    .update(comments)
    .set({ deletedAt: new Date().toISOString() })
    .where(eq(comments.id, id));

  return NextResponse.json({ success: true });
}
