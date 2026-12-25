'use client';

// Shown in place of a list that could not be loaded. Trying again reloads the
// page, which also re-checks who is signed in.
export default function LoadFailed({ onRetry }: { onRetry?: () => void }) {
  return (
    <div className="text-center py-16 space-y-3" role="alert">
      <p className="font-serif text-gray-500">Couldn’t load this just now.</p>
      <button
        type="button"
        onClick={onRetry ?? (() => window.location.reload())}
        className="rounded-full border border-warm-500/50 px-4 py-1.5 text-sm text-warm-600
                   hover:bg-warm-500/10 transition-colors"
      >
        Try again
      </button>
    </div>
  );
}
