'use client';

import { useEffect, useRef, useState } from 'react';
import { useNavLists, useNews } from '@/lib/useMe';
import { sections } from '@/lib/extensions/client';
import { APP_NAME } from '@/lib/appName';

// A fixed place, or one of your own: `list:<id>` for a list's page,
// `x:<id>` for a section an extension adds.
type Place = 'home' | 'feed' | 'songs' | 'lists' | 'dates' | 'trash';
// 'download', 'import' and 'year' are pages with no menu entry of their own:
// Home links to them (Import from Download). 'search' is the magnifying glass
// in the top bar.
type Tab = Place | 'download' | 'import' | 'year' | 'search' | `list:${string}` | `x:${string}`;
type IconName = Place | 'star' | 'more' | 'search';

type Link = { key: Tab; href: string; label: string; icon: IconName };

const FIRST: Link[] = [
  { key: 'home', href: '/home', label: 'Home', icon: 'home' },
  { key: 'feed', href: '/feed', label: 'Moments', icon: 'feed' },
  { key: 'songs', href: '/songs', label: 'Songs', icon: 'songs' },
];
const LISTS: Link = { key: 'lists', href: '/lists', label: 'Lists', icon: 'lists' };

// Icons are small inline SVGs (24px grid, stroked) so they match the warm
// type instead of the emoji set the phone happens to have.
function Icon({ name, className }: { name: IconName; className?: string }) {
  const paths: Record<IconName, React.ReactNode> = {
    home: <path d="M3 11.5 12 4l9 7.5M5 10v10h5v-6h4v6h5V10" />,
    feed: <path d="M12 20.5 4.5 13a4.5 4.5 0 0 1 6.4-6.4l1.1 1.1 1.1-1.1a4.5 4.5 0 0 1 6.4 6.4L12 20.5Z" />,
    songs: <path d="M9 18V6l10-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm10-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />,
    star: <path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5l-5.4 3 1.2-6L3.3 9.3l6.1-.7L12 3Z" />,
    lists: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />,
    dates: <path d="M4 6h16v14H4V6Zm0 5h16M8 3v4m8-4v4" />,
    trash: <path d="M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13" />,
    more: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth={3} />,
    search: <path d="m20 20-4.6-4.6M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z" />,
  };
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

export default function AppHeader({ active }: { active: Tab }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  // Lists pinned to the menu show under their own titles. On a phone the
  // fourth place in the bar goes to the first of them (or to Lists when none
  // is pinned); the rest sit under More.
  const pinned: Link[] = useNavLists().map((l) => ({
    key: `list:${l.id}` as Tab,
    href: `/lists/${l.id}`,
    label: l.title,
    icon: 'star' as IconName,
  }));
  const main: Link[] = [...FIRST, pinned[0] ?? LISTS];

  // The secondary places. Extensions may add sections of their own.
  const extra: Link[] = [
    ...pinned.slice(1),
    ...(pinned.length > 0 ? [LISTS] : []),
    { key: 'dates', href: '/dates', label: 'Dates', icon: 'dates' as IconName },
    ...sections.map((x) => ({ key: `x:${x.id}` as Tab, href: `/x/${x.id}`, label: x.label, icon: 'star' as IconName })),
    { key: 'trash', href: '/trash', label: 'Trash', icon: 'trash' as IconName },
  ];
  const moreActive = extra.some((t) => t.key === active);

  // A dot on each place the other person has added to since you last looked.
  // Never on the page you are on: opening it is the looking. "Lists" stands
  // for every list that has no place of its own in the menu.
  const news = useNews();
  const pinnedIds = new Set(pinned.map((p) => p.key));
  const fresh = (key: Tab): boolean => {
    if (key === active) return false;
    if (key === 'feed') return news.noticing > 0;
    if (key === 'songs') return news.jukebox > 0;
    if (key === 'dates') return news.dates > 0;
    if (key === 'lists') return news.lists.some((l) => !pinnedIds.has(`list:${l.id}`) && `list:${l.id}` !== active);
    if (key.startsWith('list:')) return news.lists.some((l) => `list:${l.id}` === key);
    return false;
  };
  const dot = <span className="inline-block w-1.5 h-1.5 rounded-full bg-warm-500" aria-hidden="true" />;
  const said = <span className="sr-only"> (something new)</span>;

  useEffect(() => {
    if (!moreOpen) return;
    function close(e: MouseEvent | TouchEvent) {
      if (!moreRef.current?.contains(e.target as Node)) setMoreOpen(false);
    }
    document.addEventListener('mousedown', close);
    document.addEventListener('touchstart', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('touchstart', close);
    };
  }, [moreOpen]);

  async function logout() {
    try {
      await fetch('/api/logout', { method: 'POST' });
    } finally {
      // Hard navigation guarantees a clean reload with the cookie cleared.
      window.location.href = '/';
    }
  }

  const desktopLink = (key: Tab) =>
    active === key
      ? 'text-warm-600 font-medium'
      : 'text-gray-500 hover:text-gray-800 transition-colors';

  return (
    <>
      {/* Top bar: on phones just the wordmark; on wider screens the full text nav. */}
      <header className="sticky top-0 z-20 bg-cream-100/90 backdrop-blur-sm border-b border-gray-100">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <a href="/home" className="font-serif text-lg sm:text-xl font-bold text-gray-800 shrink-0">
            {APP_NAME}
          </a>
          {/* On phones the magnifying glass is the only thing beside the name. */}
          <a
            href="/search"
            aria-label="Search"
            aria-current={active === 'search' ? 'page' : undefined}
            className={`sm:hidden -mr-1 p-1 ${active === 'search' ? 'text-warm-600' : 'text-gray-500'}`}
          >
            <Icon name="search" className="w-6 h-6" />
          </a>
          <nav className="hidden sm:flex items-center gap-4 text-sm">
            {[...main, ...extra.filter((t) => t.key !== 'trash')].map((t) => (
              <a key={t.key} href={t.href} className={`${desktopLink(t.key)} inline-flex items-center gap-1`}>
                {t.label}
                {fresh(t.key) && (
                  <>
                    {dot}
                    {said}
                  </>
                )}
              </a>
            ))}
            <a
              href="/search"
              title="Search"
              aria-label="Search"
              className={active === 'search' ? 'text-warm-600' : 'text-gray-400 hover:text-gray-800 transition-colors'}
            >
              <Icon name="search" className="w-5 h-5" />
            </a>
            <a
              href="/trash"
              title="Trash"
              className={active === 'trash' ? 'text-warm-600 font-medium' : 'text-gray-400 hover:text-gray-800 transition-colors'}
            >
              Trash
            </a>
            <button
              type="button"
              onClick={logout}
              className="shrink-0 rounded-full border border-gray-300 px-3 py-1.5
                         text-gray-600 hover:bg-white hover:text-gray-900
                         active:bg-gray-100 transition-colors"
            >
              Sign out
            </button>
          </nav>
        </div>
      </header>

      {/* Bottom bar, phones only. Sits above the home indicator (safe area). */}
      <nav
        className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-cream-50/95 backdrop-blur-sm border-t border-gray-200"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        aria-label="Sections"
      >
        <div className="grid grid-cols-5">
          {main.map((t) => {
            const on = active === t.key;
            return (
              <a
                key={t.key}
                href={t.href}
                aria-current={on ? 'page' : undefined}
                className={`flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium transition-colors ${
                  on ? 'text-warm-600' : 'text-gray-400 active:text-gray-600'
                }`}
              >
                <span className="relative">
                  <Icon name={t.icon} className={`w-6 h-6 ${on ? 'fill-warm-500/15' : ''}`} />
                  {fresh(t.key) && <span className="absolute -top-0.5 -right-1.5">{dot}</span>}
                </span>
                <span className="max-w-full truncate px-1">
                  {t.label}
                  {fresh(t.key) && said}
                </span>
              </a>
            );
          })}

          <div ref={moreRef} className="relative">
            <button
              type="button"
              onClick={() => setMoreOpen((o) => !o)}
              aria-expanded={moreOpen}
              aria-haspopup="menu"
              className={`w-full flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium transition-colors ${
                moreActive || moreOpen ? 'text-warm-600' : 'text-gray-400 active:text-gray-600'
              }`}
            >
              <span className="relative">
                <Icon name="more" className="w-6 h-6" />
                {extra.some((t) => fresh(t.key)) && <span className="absolute -top-0.5 -right-1.5">{dot}</span>}
              </span>
              More
              {extra.some((t) => fresh(t.key)) && said}
            </button>

            {moreOpen && (
              <div
                role="menu"
                className="absolute bottom-full right-2 mb-2 w-44 rounded-2xl bg-white shadow-lg border border-gray-100 py-1 overflow-hidden"
              >
                {extra.map((t) => (
                  <a
                    key={t.key}
                    href={t.href}
                    role="menuitem"
                    className={`flex items-center gap-3 px-4 py-3 text-sm ${
                      active === t.key ? 'text-warm-600 font-medium bg-warm-500/5' : 'text-gray-700 active:bg-cream-50'
                    }`}
                  >
                    <Icon name={t.icon} className="w-5 h-5" />
                    <span className="min-w-0 truncate">{t.label}</span>
                    {fresh(t.key) && (
                      <>
                        {dot}
                        {said}
                      </>
                    )}
                  </a>
                ))}
                <button
                  type="button"
                  role="menuitem"
                  onClick={logout}
                  className="w-full flex items-center gap-3 px-4 py-3 text-sm text-gray-500 border-t border-gray-100 active:bg-cream-50"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5" aria-hidden="true">
                    <path d="M10 4H5v16h5M14 8l4 4-4 4m4-4H9" />
                  </svg>
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </nav>
    </>
  );
}
