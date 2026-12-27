'use client';

import { getJson } from '@/lib/getJson';
import LoadFailed from '@/components/LoadFailed';
import { useEffect, useState } from 'react';
import AppHeader from '@/components/AppHeader';
import NoticingCard, { type MomentEntry } from '@/components/consumer/NoticingCard';
import SongCard, { type SongEntry } from '@/components/consumer/SongCard';
import ItemCard from '@/components/consumer/ItemCard';
import { HomeCards } from '@/components/ExtensionSlots';
import { labelStyle, type ItemView, type ListView } from '@/lib/lists';
import DateCard, { type SharedDateView } from '@/components/consumer/DateCard';
import { PEOPLE } from '@/lib/people';
import { todayIso, upcoming } from '@/lib/dates';
import { otherOf, useNews, type Role } from '@/lib/useMe';

type Home = {
  viewer: Role;
  moments: MomentEntry[];
  songs: SongEntry[];
  // Added on today's date in an earlier year. Usually empty.
  onThisDay: { moments: MomentEntry[]; songs: SongEntry[] };
  lists: {
    list: ListView;
    total: number;
    // The latest few, for lists pinned to the menu; empty otherwise.
    latest: ItemView[];
    awaiting: { count: number; sample: { id: string; title: string; label: string | null }[] };
  }[];
  dates: SharedDateView[];
};

function Section({
  title,
  href,
  linkLabel,
  children,
}: {
  title: string;
  href: string;
  linkLabel: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="font-serif text-xl text-gray-800">{title}</h2>
        <a href={href} className="text-xs text-warm-600 hover:text-warm-700 font-medium">
          {linkLabel} →
        </a>
      </div>
      {children}
    </section>
  );
}

// "2 years ago today", from the year something was added (on this calendar).
function yearsAgoToday(createdAt: string, today: string): string {
  const years = Number(today.slice(0, 4)) - new Date(createdAt).getFullYear();
  return years === 1 ? 'A year ago today' : `${years} years ago today`;
}

// What the other person has added since you last opened each section. Each
// line goes to its section, and opening it is what clears it.
function SinceYouLooked({ viewer }: { viewer: Role }) {
  const news = useNews();
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const lines = [
    news.noticing > 0 && { href: '/feed', text: count(news.noticing, 'moment', 'moments') },
    news.jukebox > 0 && { href: '/songs', text: count(news.jukebox, 'song', 'songs') },
    news.dates > 0 && { href: '/dates', text: count(news.dates, 'date', 'dates') },
    ...news.lists.map((l) => ({ href: `/lists/${l.id}`, text: `${l.count} on ${l.emoji ? `${l.emoji} ` : ''}${l.title}` })),
  ].filter((l): l is { href: string; text: string } => !!l);
  if (lines.length === 0) return null;

  return (
    <section className="bg-white rounded-2xl p-5 shadow-sm border border-warm-500/30">
      <h2 className="text-sm font-medium text-warm-700">
        New from {PEOPLE[otherOf(viewer)]} since you last looked
      </h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {lines.map((l) => (
          <a
            key={l.href}
            href={l.href}
            className="px-3 py-1.5 rounded-full text-sm bg-cream-50 text-gray-700 border border-gray-200
                       hover:border-warm-500/50 transition-colors"
          >
            {l.text}
          </a>
        ))}
      </div>
    </section>
  );
}

function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 5) return 'Still up';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  if (h < 21) return 'Good evening';
  return 'Good night';
}

export default function HomePage() {
  const [data, setData] = useState<Home | null>(null);
  const [failed, setFailed] = useState(false);
  const today = todayIso();

  useEffect(() => {
    // The server keeps times in UTC, so it is told which day it is here.
    getJson<Home>(`/api/home?today=${today}&offset=${-new Date().getTimezoneOffset()}`)
      .then(setData)
      .catch(() => setFailed(true));
  }, [today]);

  // The soonest date that has not passed (a repeating one never passes).
  const nextDate = data
    ? [...data.dates]
        .map((d) => ({ d, u: upcoming(d.date, d.repeats, today) }))
        .filter((x) => !x.u.past)
        .sort((a, b) => a.u.daysUntil - b.u.daysUntil)[0]?.d ?? null
    : null;

  return (
    <div className="min-h-screen bg-cream-100">
      <AppHeader active="home" />

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-8">
        {!data && failed ? (
          <LoadFailed />
        ) : !data ? (
          <p className="text-center text-gray-400 animate-pulse font-serif py-16">
            Loading…
          </p>
        ) : (
          <>
            <div>
              <h1 className="font-serif text-3xl text-gray-800">
                {greeting()}, {PEOPLE[data.viewer]}
              </h1>
              <p className="text-sm text-gray-400 mt-1">Here’s what’s new between the two of you.</p>
            </div>

            <SinceYouLooked viewer={data.viewer} />

            <HomeCards myRole={data.viewer} />

            {/* Lists with something waiting for your stars */}
            {data.lists
              .filter((l) => l.awaiting.count > 0)
              .map(({ list, awaiting }) => (
                <a
                  key={list.id}
                  href={`/lists/${list.id}`}
                  className="block bg-white rounded-2xl p-5 shadow-sm border border-warm-500/40 hover:border-warm-500 transition-colors"
                >
                  <p className="text-sm text-warm-700 font-medium">
                    {awaiting.count === 1
                      ? `1 in ${list.title} is waiting for your stars`
                      : `${awaiting.count} in ${list.title} are waiting for your stars`}
                  </p>
                  <div className="flex flex-wrap gap-2 mt-3">
                    {awaiting.sample.map((i) => (
                      <span
                        key={i.id}
                        className={`font-serif text-base px-3 py-1 rounded-full ${labelStyle(list.labels, i.label).chip}`}
                      >
                        {i.title}
                      </span>
                    ))}
                    {awaiting.count > awaiting.sample.length && (
                      <span className="text-sm text-gray-400 self-center">
                        +{awaiting.count - awaiting.sample.length} more
                      </span>
                    )}
                  </div>
                </a>
              ))}

            {/* Next date */}
            {nextDate && (
              <Section title="Coming up" href="/dates" linkLabel="All dates">
                <DateCard item={nextDate} today={today} compact />
              </Section>
            )}

            {/* What was added on this date in earlier years, when there is any */}
            {data.onThisDay.moments.length + data.onThisDay.songs.length > 0 && (
              <section className="space-y-3">
                <h2 className="font-serif text-xl text-gray-800">On this day</h2>
                <div className="space-y-4">
                  {data.onThisDay.moments.map((m) => (
                    <div key={m.id} className="space-y-1.5">
                      <p className="text-xs text-warm-700 font-medium">{yearsAgoToday(m.createdAt, today)}</p>
                      <NoticingCard entry={m} myRole={data.viewer} />
                    </div>
                  ))}
                  {data.onThisDay.songs.map((s) => (
                    <div key={s.id} className="space-y-1.5">
                      <p className="text-xs text-warm-700 font-medium">{yearsAgoToday(s.createdAt, today)}</p>
                      <SongCard entry={s} myRole={data.viewer} />
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Latest moments */}
            <Section title="Moments" href="/feed" linkLabel="All moments">
              {data.moments.length === 0 ? (
                <p className="text-sm text-gray-400 italic">No moments yet — share the first one 💛</p>
              ) : (
                <div className="space-y-4">
                  {data.moments.map((m) => (
                    <NoticingCard key={m.id} entry={m} myRole={data.viewer} />
                  ))}
                </div>
              )}
            </Section>

            {/* Latest songs */}
            <Section title="Songs" href="/songs" linkLabel="All songs">
              {data.songs.length === 0 ? (
                <p className="text-sm text-gray-400 italic">No songs yet 🎵</p>
              ) : (
                <div className="space-y-4">
                  {data.songs.map((s) => (
                    <SongCard key={s.id} entry={s} myRole={data.viewer} />
                  ))}
                </div>
              )}
            </Section>

            {/* The latest from each list pinned to the menu */}
            {data.lists
              .filter((l) => l.list.pinned)
              .map(({ list, total, latest }) => (
                <Section
                  key={list.id}
                  title={list.title}
                  href={`/lists/${list.id}`}
                  linkLabel={total > 0 ? `All ${total}` : 'Open'}
                >
                  {latest.length === 0 ? (
                    <p className="text-sm text-gray-400 italic">Nothing on it yet</p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {latest.map((i) => (
                        <ItemCard key={i.id} list={list} item={i} myRole={data.viewer} />
                      ))}
                    </div>
                  )}
                </Section>
              ))}

            <p className="text-center text-xs text-gray-400 pt-2">
              <a href="/year" className="hover:text-gray-600 underline underline-offset-2 transition-colors">
                The year so far
              </a>
              <span className="mx-2">·</span>
              <a href="/download" className="hover:text-gray-600 underline underline-offset-2 transition-colors">
                Download a copy of everything
              </a>
            </p>
          </>
        )}
      </main>
    </div>
  );
}
