'use client';

import { useState } from 'react';
import AppHeader from '@/components/AppHeader';
import { PEOPLE } from '@/lib/people';
import { forgetMe } from '@/lib/useMe';
import { NotACopy, RestoreStopped, describeCopy, openCopy, restore, type OpenedCopy, type Restored } from '@/lib/restore';

type State =
  | { step: 'pick'; message?: string }
  | { step: 'opening' }
  | { step: 'ready'; copy: OpenedCopy; message?: string }
  | { step: 'working'; copy: OpenedCopy; phase: 'media' | 'data'; done: number; total: number }
  | { step: 'done'; result: Restored };

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// What a copy's rows are called on the page.
const NAMES: Record<string, [string, string]> = {
  entries: ['moment or song', 'moments and songs'],
  lists: ['list', 'lists'],
  items: ['thing on a list', 'things on lists'],
  dates: ['date', 'dates'],
  comments: ['comment', 'comments'],
  reactions: ['reaction', 'reactions'],
  ratings: ['rating', 'ratings'],
};

// Read a downloaded copy back in: whatever it holds that is not here is added.
export default function ImportPage() {
  const [state, setState] = useState<State>({ step: 'pick' });

  async function pick(file: File | undefined) {
    if (!file) return;
    setState({ step: 'opening' });
    try {
      setState({ step: 'ready', copy: await openCopy(file) });
    } catch (e) {
      setState({ step: 'pick', message: e instanceof NotACopy ? e.message : 'That file could not be opened.' });
    }
  }

  async function run(copy: OpenedCopy) {
    setState({ step: 'working', copy, phase: 'media', done: 0, total: 0 });
    try {
      const result = await restore(copy, (phase, done, total) =>
        setState({ step: 'working', copy, phase, done, total })
      );
      forgetMe(); // a list that came back may belong in the menu
      setState({ step: 'done', result });
    } catch (e) {
      setState({
        step: 'ready',
        copy,
        message: `${e instanceof RestoreStopped ? e.message : 'Something went wrong.'} It stopped part-way. Nothing is lost or doubled: press the button again and it carries on.`,
      });
    }
  }

  const about = state.step === 'ready' || state.step === 'working' ? describeCopy(state.copy) : null;
  const added = state.step === 'done' ? Object.entries(state.result.added).filter(([, n]) => n > 0) : [];

  return (
    <div className="min-h-screen bg-cream-100">
      <AppHeader active="import" />

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-5">
        <div>
          <h1 className="font-serif text-2xl text-gray-800">Put a copy back</h1>
          <p className="text-sm text-gray-400 mt-1">Read in a file made by Download a copy.</p>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-4">
          <ul className="text-sm text-gray-600 space-y-1.5 list-disc pl-5">
            <li>Only what is missing here is added.</li>
            <li>Anything already here stays exactly as it is, even if the copy has it differently.</li>
            <li>Nothing is removed, and what is in the Trash stays in the Trash.</li>
          </ul>

          {(state.step === 'pick' || state.step === 'opening') && (
            <label
              className={`block w-full py-3 rounded-xl text-center font-medium transition-colors cursor-pointer
                          bg-warm-600 text-white hover:bg-warm-700 ${state.step === 'opening' ? 'opacity-50 pointer-events-none' : ''}`}
            >
              {state.step === 'opening' ? 'Opening…' : 'Choose the file'}
              <input
                type="file"
                accept=".zip,application/zip"
                className="sr-only"
                disabled={state.step === 'opening'}
                onChange={(e) => pick(e.target.files?.[0])}
              />
            </label>
          )}

          {about && (
            <div className="text-sm text-gray-600 space-y-1">
              <p className="font-medium text-gray-800">
                A copy
                {about.exportedAt &&
                  ` from ${new Date(about.exportedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`}
                {about.exportedBy && `, made by ${PEOPLE[about.exportedBy]}`}
              </p>
              <p>
                {[
                  count(about.moments, 'moment', 'moments'),
                  count(about.songs, 'song', 'songs'),
                  `${count(about.lists, 'list', 'lists')} with ${count(about.items, 'thing', 'things')}`,
                  count(about.dates, 'date', 'dates'),
                  count(about.files, 'photo or voice note', 'photos and voice notes'),
                ].join(' · ')}
              </p>
              {about.withheld > 0 && (
                <p className="text-gray-400">
                  {count(about.withheld, 'thing comes', 'things come')} without stars or comments: they were on a list
                  with hidden stars and had not been rated by whoever made the copy.
                </p>
              )}
              {about.absent > 0 && (
                <p className="text-warm-700">
                  {count(about.absent, 'photo or voice note is', 'photos and voice notes are')} not in the file.
                </p>
              )}
            </div>
          )}

          {(state.step === 'ready' || state.step === 'working') && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => run(state.copy)}
                disabled={state.step === 'working'}
                className="flex-1 py-3 rounded-xl bg-warm-600 text-white font-medium hover:bg-warm-700
                           disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {state.step === 'working'
                  ? state.phase === 'media'
                    ? `Putting back photos and voice notes: ${state.done} of ${state.total}…`
                    : `Adding what is missing: ${state.done} of ${state.total}…`
                  : 'Add what is missing'}
              </button>
              <button
                type="button"
                onClick={() => setState({ step: 'pick' })}
                disabled={state.step === 'working'}
                className="px-5 py-3 rounded-xl text-gray-500 hover:text-gray-700 transition-colors
                           disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
            </div>
          )}

          {state.step === 'done' && (
            <div className="text-sm text-gray-600 space-y-1" role="status">
              <p className="font-medium text-gray-800">
                {added.length === 0 && state.result.media.added === 0 ? 'Everything in that copy was already here.' : 'Done.'}
              </p>
              {added.length > 0 && (
                <p>Added: {added.map(([what, n]) => count(n, ...(NAMES[what] ?? [what, what]))).join(', ')}.</p>
              )}
              {state.result.media.added > 0 && (
                <p>Put back: {count(state.result.media.added, 'photo or voice note', 'photos and voice notes')}.</p>
              )}
              {state.result.existing + state.result.media.kept > 0 && (
                <p>Already here, left as it was: {state.result.existing + state.result.media.kept}.</p>
              )}
              {state.result.skipped > 0 && (
                <p className="text-warm-700">
                  Left out: {state.result.skipped}, which {state.result.skipped === 1 ? 'was' : 'were'} not something
                  this app could have written.
                </p>
              )}
              {state.result.media.absent > 0 && (
                <p className="text-warm-700">
                  {count(state.result.media.absent, 'photo or voice note was', 'photos and voice notes were')} not in the
                  file, so {state.result.media.absent === 1 ? 'it shows' : 'they show'} as missing.
                </p>
              )}
              <p className="pt-2">
                <a href="/home" className="text-warm-600 hover:text-warm-700 font-medium">
                  Back to Home
                </a>
              </p>
            </div>
          )}

          {'message' in state && state.message && (
            <p className="text-sm text-red-500" role="alert">
              {state.message}
            </p>
          )}
        </div>

        <p className="text-xs text-gray-400">
          The file is opened on this device and sent up a piece at a time, so a large copy takes a little while and
          wants a good connection. It can be run again at any time: the second run adds nothing.
        </p>
      </main>
    </div>
  );
}
