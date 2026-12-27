'use client';

import { useEffect, useState } from 'react';
import AppHeader from '@/components/AppHeader';
import LoadFailed from '@/components/LoadFailed';
import NoticingCard from '@/components/consumer/NoticingCard';
import { PEOPLE } from '@/lib/people';
import { otherOf, useMe } from '@/lib/useMe';
import { getJson } from '@/lib/getJson';
import { monthLabel } from '@/lib/dates';
import type { YearReview } from '@/lib/yearReview';

const src = (key: string) => `/api/media/${encodeURIComponent(key)}`;
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

// '2026-03-14' → '14 March'
function dayLabel(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
}

function Number_({ n, label }: { n: number; label: string }) {
  return (
    <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
      <p className="font-serif text-3xl text-gray-800">{n}</p>
      <p className="text-xs text-gray-400 mt-1">{label}</p>
    </div>
  );
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="font-serif text-xl text-gray-800">{title}</h2>
      {children}
    </section>
  );
}

// A year, looked back on. Every line is a count or one of your own things.
export default function YearPage() {
  const myRole = useMe();
  const [year, setYear] = useState<number | null>(null);
  const [data, setData] = useState<YearReview | null>(null);
  const [failed, setFailed] = useState(false);

  // /year?y=2025; without it, this year.
  useEffect(() => {
    const asked = Number(new URLSearchParams(window.location.search).get('y'));
    setYear(Number.isInteger(asked) && asked > 2000 ? asked : new Date().getFullYear());
  }, []);

  useEffect(() => {
    if (year === null) return;
    let current = true;
    setData(null);
    setFailed(false);
    window.history.replaceState(null, '', `/year?y=${year}`);
    getJson<YearReview>(`/api/year?year=${year}&offset=${-new Date().getTimezoneOffset()}`)
      .then((d) => current && setData(d))
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [year]);

  const c = data?.counts;
  const empty = c && c.moments + c.songs + c.items + c.dates === 0;
  // The years to step between: the ones with something, and the one shown.
  const years = data ? [...new Set([...data.years, data.year])].sort((a, b) => b - a) : [];
  const viewer = myRole ?? 'publisher';
  const order = [viewer, otherOf(viewer)] as const;

  return (
    <div className="min-h-screen bg-cream-100">
      <AppHeader active="year" />

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-8">
        {failed ? (
          <LoadFailed />
        ) : !data || !c ? (
          <p className="text-center text-gray-400 animate-pulse font-serif py-16">Loading…</p>
        ) : (
          <>
            <div>
              <h1 className="font-serif text-3xl text-gray-800">{data.year}, the two of you</h1>
              {years.length > 1 && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {years.map((y) => (
                    <button
                      key={y}
                      type="button"
                      onClick={() => setYear(y)}
                      aria-pressed={y === data.year}
                      className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
                        y === data.year
                          ? 'bg-warm-600 border-warm-600 text-white'
                          : 'bg-cream-50 border-gray-200 text-gray-600 hover:border-gray-300'
                      }`}
                    >
                      {y}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {empty ? (
              <p className="text-center text-gray-400 font-serif py-10">Nothing was added in {data.year}.</p>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <Number_ n={c.moments} label={plural(c.moments, 'moment', 'moments')} />
                  <Number_ n={c.photos} label={plural(c.photos, 'photo', 'photos')} />
                  <Number_ n={c.voice} label={plural(c.voice, 'voice note', 'voice notes')} />
                  <Number_ n={c.songs} label={plural(c.songs, 'song', 'songs')} />
                  <Number_ n={c.items} label={plural(c.items, 'thing added to a list', 'things added to lists')} />
                  <Number_ n={c.dates} label={plural(c.dates, 'date added', 'dates added')} />
                </div>

                {(data.busiestMonth || c.reactions > 0 || c.comments > 0 || c.ticked > 0) && (
                  <ul className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-2 text-sm text-gray-700">
                    {data.busiestMonth && (
                      <li>
                        The busiest month was <strong className="font-medium">{monthLabel(data.busiestMonth.month)}</strong>:{' '}
                        {data.busiestMonth.count} {plural(data.busiestMonth.count, 'moment or song', 'moments and songs')}.
                      </li>
                    )}
                    {data.busiestDay && (
                      <li>
                        The fullest day was <strong className="font-medium">{dayLabel(data.busiestDay.day)}</strong>, with{' '}
                        {data.busiestDay.count}.
                      </li>
                    )}
                    {c.reactions > 0 && (
                      <li>
                        {c.reactions} {plural(c.reactions, 'reaction', 'reactions')}
                        {data.emoji.length > 0 && (
                          <>
                            {' '}
                            — {data.emoji.map((e) => `${e.emoji} ${e.count}`).join('  ')}
                          </>
                        )}
                      </li>
                    )}
                    {c.comments > 0 && (
                      <li>
                        {c.comments} {plural(c.comments, 'comment', 'comments')} between you.
                      </li>
                    )}
                    {c.ticked > 0 && (
                      <li>
                        {c.ticked} {plural(c.ticked, 'thing', 'things')} ticked off.
                      </li>
                    )}
                  </ul>
                )}

                <Part title="Who added what">
                  <div className="grid grid-cols-2 gap-3">
                    {order.map((who) => (
                      <div key={who} className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 text-sm text-gray-600">
                        <p className="font-medium text-gray-800">
                          {PEOPLE[who]}
                          {myRole === who && <span className="text-gray-400 font-normal"> (you)</span>}
                        </p>
                        <p className="mt-2">
                          {data.people[who].moments} {plural(data.people[who].moments, 'moment', 'moments')}
                        </p>
                        <p>
                          {data.people[who].songs} {plural(data.people[who].songs, 'song', 'songs')}
                        </p>
                        <p>
                          {data.people[who].items} on lists
                        </p>
                      </div>
                    ))}
                  </div>
                </Part>

                {data.photos.length > 0 && (
                  <Part title="A few photos from the year">
                    <div className="grid grid-cols-3 gap-1.5 rounded-2xl overflow-hidden">
                      {data.photos.map((p) => (
                        <a key={p.key} href={src(p.key)} target="_blank" rel="noreferrer" className="block aspect-square bg-cream-50">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={src(p.key)} alt="" loading="lazy" className="w-full h-full object-cover" />
                        </a>
                      ))}
                    </div>
                  </Part>
                )}

                {data.first && (
                  <Part title="The first moment of the year">
                    <NoticingCard entry={data.first} myRole={myRole} />
                  </Part>
                )}

                {data.favourites.length > 0 && (
                  <Part title="The ones that drew the most">
                    <div className="space-y-4">
                      {data.favourites.map((entry) => (
                        <NoticingCard key={entry.id} entry={entry} myRole={myRole} />
                      ))}
                    </div>
                  </Part>
                )}

                {data.bothLoved.total > 0 && (
                  <Part title="★ You both loved">
                    <div className="flex flex-wrap gap-2">
                      {data.bothLoved.items.map((i) => (
                        <a
                          key={i.id}
                          href={`/lists/${i.listId}?q=${encodeURIComponent(i.title)}`}
                          className="px-3 py-1.5 rounded-full text-sm bg-white text-gray-700 border border-gray-200
                                     hover:border-warm-500/50 transition-colors"
                        >
                          {i.listEmoji ? `${i.listEmoji} ` : ''}
                          {i.title}
                        </a>
                      ))}
                      {data.bothLoved.total > data.bothLoved.items.length && (
                        <span className="px-3 py-1.5 text-sm text-gray-400">
                          +{data.bothLoved.total - data.bothLoved.items.length} more
                        </span>
                      )}
                    </div>
                  </Part>
                )}

                {data.lists.length > 0 && (
                  <Part title="Where the lists grew">
                    <div className="flex flex-wrap gap-2">
                      {data.lists.map((l) => (
                        <a
                          key={l.id}
                          href={`/lists/${l.id}`}
                          className="px-3 py-1.5 rounded-full text-sm bg-white text-gray-700 border border-gray-200
                                     hover:border-warm-500/50 transition-colors"
                        >
                          {l.emoji ? `${l.emoji} ` : ''}
                          {l.title} <span className="text-gray-400">+{l.count}</span>
                        </a>
                      ))}
                    </div>
                  </Part>
                )}
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
