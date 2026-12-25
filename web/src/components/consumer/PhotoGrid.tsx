'use client';

import { useEffect, useState } from 'react';

const src = (key: string) => `/api/media/${encodeURIComponent(key)}`;

// One photo shows full width; several tile into a grid, and tapping any of them
// opens a simple full-screen viewer with previous/next.
export default function PhotoGrid({ mediaKeys }: { mediaKeys: string[] }) {
  const [openAt, setOpenAt] = useState<number | null>(null);

  useEffect(() => {
    if (openAt === null) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpenAt(null);
      if (e.key === 'ArrowRight') setOpenAt((i) => (i === null ? i : (i + 1) % mediaKeys.length));
      if (e.key === 'ArrowLeft')
        setOpenAt((i) => (i === null ? i : (i - 1 + mediaKeys.length) % mediaKeys.length));
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openAt, mediaKeys.length]);

  if (mediaKeys.length === 0) return null;

  const grid =
    mediaKeys.length === 1
      ? 'grid-cols-1'
      : mediaKeys.length === 2 || mediaKeys.length === 4
        ? 'grid-cols-2'
        : 'grid-cols-3';

  return (
    <>
      <div className={`grid ${grid} gap-0.5`}>
        {mediaKeys.map((key, i) => (
          <button
            key={key}
            type="button"
            onClick={() => setOpenAt(i)}
            className={`block w-full overflow-hidden ${
              mediaKeys.length === 1 ? 'aspect-[4/3]' : 'aspect-square'
            }`}
            aria-label={`Open photo ${i + 1} of ${mediaKeys.length}`}
          >
            <img src={src(key)} alt="" className="w-full h-full object-cover" loading="lazy" />
          </button>
        ))}
      </div>

      {openAt !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center"
          onClick={() => setOpenAt(null)}
          role="dialog"
          aria-modal="true"
        >
          <img
            src={src(mediaKeys[openAt])}
            alt=""
            className="max-w-full max-h-full object-contain"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            type="button"
            onClick={() => setOpenAt(null)}
            className="absolute top-4 right-4 text-white/80 hover:text-white text-2xl leading-none"
            aria-label="Close"
          >
            ✕
          </button>
          {mediaKeys.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenAt((openAt - 1 + mediaKeys.length) % mediaKeys.length);
                }}
                className="absolute left-2 top-1/2 -translate-y-1/2 text-white/80 hover:text-white
                           text-3xl px-3 py-6"
                aria-label="Previous photo"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenAt((openAt + 1) % mediaKeys.length);
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-white/80 hover:text-white
                           text-3xl px-3 py-6"
                aria-label="Next photo"
              >
                ›
              </button>
              <p className="absolute bottom-4 left-0 right-0 text-center text-white/70 text-sm">
                {openAt + 1} / {mediaKeys.length}
              </p>
            </>
          )}
        </div>
      )}
    </>
  );
}
