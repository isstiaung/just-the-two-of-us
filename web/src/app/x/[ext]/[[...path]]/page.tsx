'use client';

import { use } from 'react';
import AppHeader from '@/components/AppHeader';
import EmptyState from '@/components/consumer/EmptyState';
import LoadFailed from '@/components/LoadFailed';
import { clientExtensions } from '@/lib/extensions/client';
import { useMeResult } from '@/lib/useMe';

// /x/<extension> and anything below it: the page of a section an extension adds.
export default function ExtensionPage({
  params,
}: {
  params: Promise<{ ext: string; path?: string[] }>;
}) {
  const { ext, path = [] } = use(params);
  const me = useMeResult();
  const Page = clientExtensions.find((x) => x.id === ext)?.section?.Page;

  return (
    <div className="min-h-screen bg-cream-100">
      <AppHeader active={`x:${ext}`} />
      <main className="max-w-3xl mx-auto px-4 py-6 space-y-5">
        {!Page ? (
          <EmptyState message="There is nothing here" />
        ) : me === null ? (
          <LoadFailed />
        ) : !me ? (
          <p className="text-center text-gray-400 animate-pulse font-serif py-16">Loading…</p>
        ) : (
          <Page path={path} myRole={me.role} />
        )}
      </main>
    </div>
  );
}
